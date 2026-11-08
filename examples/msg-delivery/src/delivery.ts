import type { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { createAuthorizer } from './lib/rbac';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { compilePattern } from './lib/urlMatch';
import { canShow, pruneImpressions, validateRule, type CapRule } from './lib/frequencyCap';
import { consumeMagicToken, createMagicToken, MagicLinkError } from './lib/magicLink';
import { verifyLineSignature } from './lib/webhookSignature';
import { transaction, withActor, processOnce } from './lib/sqliteDb';
import type { createFieldCipher } from './lib/fieldCrypto';
import { invitationStore, membershipOf, type AccountRole, type Membership, type NewMember, type OrgRole } from './repos';
import type { Mfa } from './mfa';
import { hashPassword } from './lib/passwordHash';
import type { userStore } from './repos';

class EmailTaken extends Error {}
export class DeliveryError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict' | 'mfa_required' | 'bad_signature' | 'rate_limited', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'DeliveryError';
  }
}
/** アカウントのロールごとの権限。editor は viewer を、admin は editor を引き継ぐ。 */
export const authorizer = createAuthorizer({
  viewer: { permissions: ['popup:read', 'stats:read'] },
  editor: { permissions: ['popup:write'], inherits: ['viewer'] },
  admin: { permissions: ['popup:activate', 'member:manage', 'account:manage'], inherits: ['editor'] },
});
export type PopupStatus = 'draft' | 'active' | 'paused' | 'archived';
export type PopupEvent = 'activate' | 'pause' | 'archive';
export const popupFlow = defineMachine<PopupStatus, PopupEvent>({
  initial: 'draft', final: ['archived'],
  transitions: [
    { from: ['draft', 'paused'], event: 'activate', to: 'active' },
    { from: 'active', event: 'pause', to: 'paused' },
    { from: ['draft', 'active', 'paused'], event: 'archive', to: 'archived' },
  ],
});
export type Actor = { userId: number; email: string; m: Membership };
type Cipher = ReturnType<typeof createFieldCipher>;
const PERM_OF_EVENT: Record<PopupEvent, string> = { activate: 'popup:activate', pause: 'popup:write', archive: 'popup:activate' };

export const TRIGGERS = ['page_load', 'scroll', 'exit_intent', 'click'] as const;
export type PopupInput = { name: string; trigger: { type: (typeof TRIGGERS)[number]; delaySec?: number; percent?: number; selector?: string }; urlPatterns: string[]; cap: CapRule; startsAt?: string | null; endsAt?: string | null; design: { title: string; body: string; buttonLabel?: string; buttonUrl?: string; position: 'center' | 'bottom_right' | 'top_bar'; accent: string } };
type PopupRow = { id: string; account_id: string; name: string; status: PopupStatus; trigger: string; url_patterns: string; cap: string; design: string; starts_at: number | null; ends_at: number | null; version: number };

export function createDelivery(db: DatabaseSync, o: { cipher: Cipher; mfa: Mfa; users: ReturnType<typeof userStore>; now?: () => Date; baseUrl: string; invitationTtlHours?: number }) {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const actorStr = (a: Actor) => `user:${a.userId}`;

  // ---- 権限
  /** 組織の owner は、その組織のすべてのアカウントの admin。それ以外は割り当てられたロール。他の組織のアカウントは「存在しない」扱い。 */
  function roleOn(a: Actor, accountId: string): AccountRole | null {
    const acc = db.prepare('SELECT org_id FROM accounts WHERE id = ?').get(accountId) as { org_id: string } | undefined;
    if (!acc || acc.org_id !== a.m.orgId) return null;
    if (a.m.orgRole === 'owner') return 'admin';
    return a.m.accountRoles.find((r) => r.accountId === accountId)?.role ?? null;
  }
  function need(a: Actor, accountId: string, perm: string): AccountRole {
    const role = roleOn(a, accountId);
    if (!role) throw new DeliveryError('not_found', 'アカウントが見つかりません');
    if (!authorizer.can([role], perm)) throw new DeliveryError('forbidden', 'この操作を行う権限がありません');
    return role;
  }
  /** 重要な操作(招待・ロール変更・配信開始)は、二要素認証を有効にした人だけが行える。 */
  function needMfa(a: Actor) {
    if (!o.mfa.isEnabled(a.userId)) throw new DeliveryError('mfa_required', 'この操作には二要素認証の設定が必要です');
  }
  const needOwner = (a: Actor) => { if (a.m.orgRole !== 'owner') throw new DeliveryError('forbidden', '組織のオーナーだけが行える操作です'); };

  // ---- 組織・アカウント
  /** 組織の新規登録(オーナーになる)。組織の作成とオーナーの作成は 1 つのトランザクション。 */
  async function signup(input: { orgName: string; email: string; password: string }) {
    const orgId = crypto.randomUUID();
    const hash = await hashPassword(input.password);
    try {
      return transaction(db, () => {
        db.prepare('INSERT INTO orgs (id, name, created_at) VALUES (?, ?, ?)').run(orgId, input.orgName, iso());
        const r = o.users.createWithRole(input.email.toLowerCase(), hash, 'member', { orgId, orgRole: 'owner', accountRoles: [] });
        // createWithRole は重複を例外ではなく 'email_taken' で返す。トランザクションの中なら、ここで投げて組織の作成も取り消す(投げないと組織だけが残る)
        if (r === 'email_taken') throw new EmailTaken();
        return r;
      });
    } catch (e) {
      if (e instanceof EmailTaken) return 'email_taken' as const;
      throw e;
    }
  }
  function createAccount(a: Actor, input: { name: string; allowedOrigins: string[]; channelSecret: string }) {
    needOwner(a);
    if (input.allowedOrigins.some((x) => !/^https?:\/\/[^/\s]+$/.test(x))) throw new DeliveryError('invalid', '許可するサイトはオリジン(https://example.com の形式)で指定してください');
    const id = crypto.randomUUID(), sdkKey = `sdk_${randomBytes(15).toString('base64url')}`;
    db.prepare('INSERT INTO accounts (id, org_id, name, sdk_key, channel_secret, allowed_origins) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, a.m.orgId, input.name, sdkKey, o.cipher.encrypt(input.channelSecret, `account:${id}`), JSON.stringify(input.allowedOrigins));
    return { id, sdkKey };
  }
  function listAccounts(a: Actor) {
    return (db.prepare('SELECT id, name, sdk_key AS sdkKey FROM accounts WHERE org_id = ? ORDER BY name').all(a.m.orgId) as { id: string; name: string; sdkKey: string }[])
      .map((x) => ({ ...x, role: roleOn(a, x.id) })).filter((x) => x.role !== null);
  }

  // ---- 招待
  /** 招待メールを送る。リンクのトークンは DB にはハッシュだけ残り、メール本文(送信待ち)にだけ入る。許可する内容(組織・ロール)は招待に固定され、受け取った人は変えられない。 */
  async function invite(a: Actor, input: { email: string; orgRole: OrgRole; accountRoles: { accountId: string; role: AccountRole }[] }) {
    needOwner(a); needMfa(a);
    for (const r of input.accountRoles) if (roleOn(a, r.accountId) === null) throw new DeliveryError('invalid', '存在しないアカウントが指定されています');
    if (new Set(input.accountRoles.map((r) => r.accountId)).size !== input.accountRoles.length) throw new DeliveryError('invalid', '同じアカウントが重複しています');
    if (await o.users.findByEmail(input.email.toLowerCase())) throw new DeliveryError('conflict', 'このメールアドレスは既に登録されています');
    const store = invitationStore(db, { invitedBy: () => a.userId, orgId: () => a.m.orgId, now });
    const email = input.email.toLowerCase();
    // 同じ宛先への古い招待は無効にする(再送すると前のリンクは使えなくなる)
    db.prepare('DELETE FROM invitations WHERE org_id = ? AND email = ?').run(a.m.orgId, email);
    const ttl = (o.invitationTtlHours ?? 72) * 3600;
    const token = await createMagicToken(email, store, { ttlSec: ttl, now: now().getTime(), payload: { orgId: a.m.orgId, orgRole: input.orgRole, accountRoles: input.accountRoles } });
    db.prepare('INSERT INTO emails (to_email, subject, body, created_at) VALUES (?, ?, ?, ?)').run(email, '招待のお知らせ', `次のリンクから登録してください(${o.invitationTtlHours ?? 72} 時間有効):\n${o.baseUrl}/invitations/accept?token=${token}`, iso());
    return { expiresAt: now().getTime() + ttl * 1000 };
  }
  const listInvitations = (a: Actor) => { needOwner(a); return db.prepare('SELECT id, email, expires_at AS expiresAt, payload FROM invitations WHERE org_id = ? ORDER BY created_at').all(a.m.orgId).map((r) => ({ ...(r as object), payload: undefined })); };
  function revokeInvitation(a: Actor, id: string) {
    needOwner(a);
    if (!invitationStore(db, { invitedBy: () => a.userId, orgId: () => a.m.orgId, now }).revoke(a.m.orgId, id)) throw new DeliveryError('not_found', '招待が見つかりません');
  }
  /** 招待の受諾(未ログイン)。リンクは 1 回だけ使え、期限が切れていれば失敗する。許可内容は招待に固定されたもの。 */
  async function acceptInvitation(token: string, password: string) {
    const store = invitationStore(db, { invitedBy: () => 0, orgId: () => '', now });
    let rec;
    try {
      rec = await consumeMagicToken(token, store, { now: now().getTime() });
    } catch (e) {
      if (e instanceof MagicLinkError) throw new DeliveryError('invalid', '招待リンクが無効か、期限が切れています');
      throw e;
    }
    const p = rec.payload as NewMember;
    // 受諾までの間に組織・アカウントが無くなっていないか確認する(招待の内容は信頼するが、参照先の存在は確かめる)
    if (!db.prepare("SELECT 1 FROM orgs WHERE id = ? AND status = 'active'").get(p.orgId) || p.accountRoles.some((r) => !db.prepare('SELECT 1 FROM accounts WHERE id = ? AND org_id = ?').get(r.accountId, p.orgId))) throw new DeliveryError('invalid', '招待の内容が無効になっています。招待し直してもらってください');
    const created = o.users.createWithRole(rec.email, await hashPassword(password), 'member', p);
    if (created === 'email_taken') throw new DeliveryError('conflict', 'このメールアドレスは既に登録されています');
    return { user: { id: created.id, email: created.email } };
  }

  // ---- メンバーのロール
  function members(a: Actor) {
    needOwner(a);
    return db.prepare('SELECT u.id AS userId, u.email, m.org_role AS orgRole FROM org_members m JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY u.email').all(a.m.orgId)
      .map((m) => ({ ...(m as { userId: number }), accountRoles: db.prepare('SELECT account_id AS accountId, role FROM account_roles WHERE user_id = ?').all((m as { userId: number }).userId) }));
  }
  function setRole(a: Actor, userId: number, accountId: string, role: AccountRole | null) {
    needOwner(a); needMfa(a);
    if (roleOn(a, accountId) === null) throw new DeliveryError('not_found', 'アカウントが見つかりません');
    const target = db.prepare('SELECT org_role FROM org_members WHERE user_id = ? AND org_id = ?').get(userId, a.m.orgId) as { org_role: OrgRole } | undefined;
    if (!target) throw new DeliveryError('not_found', 'メンバーが見つかりません');
    if (target.org_role === 'owner') throw new DeliveryError('invalid', 'オーナーのロールは変更できません(すべてのアカウントの管理者です)');
    withActor(db, actorStr(a), () => {
      if (role === null) db.prepare('DELETE FROM account_roles WHERE account_id = ? AND user_id = ?').run(accountId, userId);
      else db.prepare('INSERT INTO account_roles (account_id, user_id, role) VALUES (?, ?, ?) ON CONFLICT (account_id, user_id) DO UPDATE SET role = excluded.role').run(accountId, userId, role);
    });
  }

  // ---- ポップアップ
  function validatePopup(i: PopupInput) {
    const errs: string[] = [];
    if (!i.name.trim() || i.name.length > 100) errs.push('名前は 1〜100 文字です');
    const t = i.trigger;
    if (!(TRIGGERS as readonly string[]).includes(t.type)) errs.push('トリガーが正しくありません');
    if (t.type === 'page_load' && !(Number.isInteger(t.delaySec ?? 0) && (t.delaySec ?? 0) >= 0 && (t.delaySec ?? 0) <= 600)) errs.push('表示までの秒数は 0〜600 です');
    if (t.type === 'scroll' && !(Number.isInteger(t.percent) && t.percent! >= 1 && t.percent! <= 100)) errs.push('スクロール位置は 1〜100% です');
    if (t.type === 'click' && !/^[#.\w\-\s>]{1,100}$/.test(t.selector ?? '')) errs.push('クリック対象のセレクターは「#id」「.class」「要素 > 要素」の形式で指定してください'); // SDK がサイト上で実行する値なので、使える文字を絞る
    if (i.urlPatterns.length > 20) errs.push('URL 条件は 20 件までです');
    for (const p of i.urlPatterns) { try { compilePattern(p); } catch (e) { errs.push(`URL 条件が正しくありません(${p.slice(0, 40)}): ${(e as Error).message}`); } }
    errs.push(...validateRule(i.cap));
    const s = i.startsAt ? Date.parse(i.startsAt) : null, e = i.endsAt ? Date.parse(i.endsAt) : null;
    if ((i.startsAt && Number.isNaN(s)) || (i.endsAt && Number.isNaN(e))) errs.push('期間の日時が正しくありません');
    else if (s !== null && e !== null && s >= e) errs.push('終了は開始より後にしてください');
    const d = i.design;
    // 表示内容は利用者のサイト上にそのまま出る。HTML は受け付けず(テキストのみ)、リンクは http(s) だけ許可する
    if (!d.title.trim() || d.title.length > 60 || d.body.length > 300 || /[<>]/.test(`${d.title}${d.body}${d.buttonLabel ?? ''}`)) errs.push('タイトル(60 文字以内)・本文(300 文字以内)は HTML を含まないテキストで入力してください');
    if (d.buttonUrl !== undefined && !/^https?:\/\/[^\s]+$/i.test(d.buttonUrl)) errs.push('ボタンのリンクは http(s) の URL にしてください');
    if (!/^#[0-9a-fA-F]{6}$/.test(d.accent)) errs.push('アクセントカラーは #RRGGBB の形式です');
    if (!['center', 'bottom_right', 'top_bar'].includes(d.position)) errs.push('表示位置が正しくありません');
    if (errs.length) throw new DeliveryError('invalid', errs[0]!, errs);
    return { starts: s, ends: e };
  }
  function createPopup(a: Actor, accountId: string, input: PopupInput) {
    need(a, accountId, 'popup:write');
    const { starts, ends } = validatePopup(input);
    const id = crypto.randomUUID();
    withActor(db, actorStr(a), () => db.prepare('INSERT INTO popups (id, account_id, name, status, trigger, url_patterns, cap, design, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, ?, \'draft\', ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, accountId, input.name.trim(), JSON.stringify(input.trigger), JSON.stringify(input.urlPatterns), JSON.stringify(input.cap), JSON.stringify(input.design), starts, ends, iso(), iso()));
    return { id, status: 'draft' as PopupStatus };
  }
  const popupRow = (a: Actor, accountId: string, id: string): PopupRow => {
    const r = db.prepare('SELECT * FROM popups WHERE id = ? AND account_id = ?').get(id, accountId) as PopupRow | undefined;
    if (!r) throw new DeliveryError('not_found', 'ポップアップが見つかりません');
    return r;
  };
  const view = (r: PopupRow) => ({ id: r.id, name: r.name, status: r.status, trigger: JSON.parse(r.trigger), urlPatterns: JSON.parse(r.url_patterns), cap: JSON.parse(r.cap), design: JSON.parse(r.design), startsAt: r.starts_at ? new Date(r.starts_at).toISOString() : null, endsAt: r.ends_at ? new Date(r.ends_at).toISOString() : null, version: r.version });
  function listPopups(a: Actor, accountId: string) {
    need(a, accountId, 'popup:read');
    return (db.prepare('SELECT * FROM popups WHERE account_id = ? ORDER BY created_at DESC').all(accountId) as PopupRow[]).map(view);
  }
  function updatePopup(a: Actor, accountId: string, id: string, version: number, input: PopupInput) {
    const role = need(a, accountId, 'popup:write');
    const cur = popupRow(a, accountId, id);
    if (cur.status === 'archived') throw new DeliveryError('conflict', 'アーカイブ済みのポップアップは編集できません');
    if (cur.status === 'active' && role !== 'admin') throw new DeliveryError('forbidden', '配信中のポップアップを変更できるのは管理者だけです(一時停止してから編集してください)');
    const { starts, ends } = validatePopup(input);
    const r = withActor(db, actorStr(a), () => db.prepare('UPDATE popups SET name = ?, trigger = ?, url_patterns = ?, cap = ?, design = ?, starts_at = ?, ends_at = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ? AND status <> \'archived\'')
      .run(input.name.trim(), JSON.stringify(input.trigger), JSON.stringify(input.urlPatterns), JSON.stringify(input.cap), JSON.stringify(input.design), starts, ends, iso(), id, version));
    if (r.changes === 0) throw new DeliveryError('conflict', '他のユーザーが先に更新しました。最新の内容を取得し直してください');
    return { id, version: version + 1 };
  }
  function transition(a: Actor, accountId: string, id: string, event: PopupEvent) {
    need(a, accountId, PERM_OF_EVENT[event]);
    if (event === 'activate') needMfa(a);
    const cur = popupRow(a, accountId, id);
    let to: PopupStatus;
    try { to = popupFlow.next(cur.status, event); } catch (e) { if (e instanceof TransitionError) throw new DeliveryError('conflict', e.message); throw e; }
    const r = withActor(db, actorStr(a), () => db.prepare('UPDATE popups SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND status = ?').run(to, iso(), id, cur.status));
    if (r.changes === 0) throw new DeliveryError('conflict', '他の操作が先に行われました');
    return { id, status: to };
  }

  // ---- 配信 SDK(未ログイン。アカウントの公開キーで識別する)
  const accountByKey = (key: string) => {
    const a = db.prepare('SELECT id, allowed_origins FROM accounts WHERE sdk_key = ?').get(key) as { id: string; allowed_origins: string } | undefined;
    if (!a) throw new DeliveryError('not_found', 'アカウントが見つかりません');
    return { id: a.id, origins: JSON.parse(a.allowed_origins) as string[] };
  };
  const VISITOR = /^[A-Za-z0-9_-]{16,64}$/;
  const history = (popupId: string, visitor: string) => (db.prepare('SELECT shown_at FROM impressions WHERE popup_id = ? AND visitor_id = ? ORDER BY shown_at').all(popupId, visitor) as { shown_at: number }[]).map((r) => r.shown_at);
  /** このページで出すポップアップを決める(配信中・期間内・URL 条件・頻度の上限)。1 ページに出すのは 1 つだけ(重ならないように、作成の早いものを優先)。 */
  function decide(sdkKey: string, url: string, visitor: string) {
    if (!VISITOR.test(visitor)) throw new DeliveryError('invalid', 'visitor が正しくありません(16〜64 文字の英数字)');
    const acc = accountByKey(sdkKey);
    const nowMs = now().getTime();
    const rows = db.prepare("SELECT * FROM popups WHERE account_id = ? AND status = 'active' AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?) ORDER BY created_at, id").all(acc.id, nowMs, nowMs) as PopupRow[];
    for (const r of rows) {
      const patterns = JSON.parse(r.url_patterns) as string[];
      if (patterns.length && !patterns.some((p) => compilePattern(p)(url))) continue;
      if (!canShow(JSON.parse(r.cap) as CapRule, history(r.id, visitor), nowMs).ok) continue;
      const v = view(r);
      return { popup: { id: v.id, trigger: v.trigger, design: v.design } };
    }
    return { popup: null };
  }
  /** 表示の記録。設定された頻度の上限を超える記録は受け付けない(SDK を改造した大量送信で数字を水増しされない)。 */
  function recordImpression(sdkKey: string, popupId: string, visitor: string) {
    if (!VISITOR.test(visitor)) throw new DeliveryError('invalid', 'visitor が正しくありません');
    const acc = accountByKey(sdkKey);
    const r = db.prepare("SELECT cap FROM popups WHERE id = ? AND account_id = ? AND status = 'active'").get(popupId, acc.id) as { cap: string } | undefined;
    if (!r) throw new DeliveryError('not_found', 'ポップアップが見つかりません');
    const rule = JSON.parse(r.cap) as CapRule, nowMs = now().getTime();
    return transaction(db, () => {
      if (!canShow(rule, history(popupId, visitor), nowMs).ok) throw new DeliveryError('rate_limited', '表示回数の上限に達しています');
      db.prepare('INSERT INTO impressions (popup_id, visitor_id, shown_at) VALUES (?, ?, ?)').run(popupId, visitor, nowMs);
      const keep = pruneImpressions(rule, history(popupId, visitor), nowMs);
      db.prepare('DELETE FROM impressions WHERE popup_id = ? AND visitor_id = ? AND shown_at NOT IN (SELECT value FROM json_each(?))').run(popupId, visitor, JSON.stringify(keep));
      return { ok: true };
    });
  }

  // ---- メッセージ基盤からの配信結果(Webhook)
  /** 署名(チャネルシークレットの HMAC)を確認し、イベント ID ごとに 1 回だけ集計する(再送されても二重に数えない)。 */
  async function ingest(sdkKey: string, rawBody: string, signature: string | null) {
    const acc = accountByKey(sdkKey);
    const secret = o.cipher.decrypt((db.prepare('SELECT channel_secret FROM accounts WHERE id = ?').get(acc.id) as { channel_secret: string }).channel_secret, `account:${acc.id}`);
    if (!(await verifyLineSignature(rawBody, signature, secret))) throw new DeliveryError('bad_signature', '署名を確認できません');
    let body: { events?: { id?: string; type?: string; timestamp?: number }[] };
    try { body = JSON.parse(rawBody); } catch { throw new DeliveryError('invalid', 'JSON を読み取れません'); }
    const events = body.events ?? [];
    if (!Array.isArray(events) || events.length > 100) throw new DeliveryError('invalid', 'events は 100 件までです');
    const col = { delivered: 'delivered', read: 'read', click: 'clicked' } as Record<string, string>;
    let processed = 0, duplicates = 0, ignored = 0;
    for (const e of events) {
      if (!e.id || typeof e.id !== 'string' || e.id.length > 100 || !e.type || !Object.hasOwn(col, e.type)) { ignored++; continue; }
      const ts = typeof e.timestamp === 'number' && e.timestamp > 0 ? e.timestamp : now().getTime();
      const day = new Date(ts + 9 * 3600_000).toISOString().slice(0, 10); // 集計日は JST
      const r = processOnce(db, `msg:${acc.id}`, e.id, () => db.prepare(`INSERT INTO delivery_stats (account_id, day, ${col[e.type!]}) VALUES (?, ?, 1) ON CONFLICT (account_id, day) DO UPDATE SET ${col[e.type!]} = ${col[e.type!]} + 1`).run(acc.id, day));
      r.first ? processed++ : duplicates++;
    }
    return { processed, duplicates, ignored };
  }
  function stats(a: Actor, accountId: string, from: string, to: string) {
    need(a, accountId, 'stats:read');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) throw new DeliveryError('invalid', '期間は YYYY-MM-DD で、開始 ≤ 終了にしてください');
    const rows = db.prepare('SELECT day, delivered, read, clicked FROM delivery_stats WHERE account_id = ? AND day BETWEEN ? AND ? ORDER BY day').all(accountId, from, to) as { day: string; delivered: number; read: number; clicked: number }[];
    const total = rows.reduce((s, r) => ({ delivered: s.delivered + r.delivered, read: s.read + r.read, clicked: s.clicked + r.clicked }), { delivered: 0, read: 0, clicked: 0 });
    const rate = (n: number, d: number) => (d === 0 ? null : Math.round((n / d) * 10000) / 100);
    return { days: rows, total, readRate: rate(total.read, total.delivered), clickRate: rate(total.clicked, total.delivered) };
  }

  return { signup, createAccount, listAccounts, invite, listInvitations, revokeInvitation, acceptInvitation, members, setRole, createPopup, listPopups, updatePopup, transition, decide, recordImpression, ingest, stats, accountByKey, roleOn };
}
export type Delivery = ReturnType<typeof createDelivery>;
