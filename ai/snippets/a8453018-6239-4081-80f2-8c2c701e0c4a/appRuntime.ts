/**
 * 仕様（AppSpec）から、認証・権限・データベース・JSON API・管理画面・監査ログ・CSV 出力を備えた業務システムを動かす。
 * 在庫・顧客・案件・予約・問い合わせ・申請・備品・勤怠のような「データを登録・検索・更新する」システムを、仕様を書くだけで立ち上げられる。
 *
 * - Web 標準の Request / Response のハンドラーを返す（Node の http への接続は appRuntime.example.ts の serve を参照）。データベースは node:sqlite（Node.js 22.13 以上）。
 * - 認証: scrypt のパスワード・ランダムなセッション（DB には sha256 だけを保存）・HttpOnly / SameSite=Strict の Cookie・失敗が続いたらロック。
 * - 権限: 役割ごと・データごと・操作ごと（read / create / update / delete）。許可されていない操作は 403、存在を知られたくないデータは 404 ではなく 403 にする。
 * - 更新は revision による楽観ロック（古い画面からの上書きは 409）。作成・更新・削除は audit に記録する。
 * - CSRF: 変更系は Origin の照合 + トークン（フォームの _csrf・API の x-csrf-token）。CSP は default-src 'none'。
 * - スキーマ変更: 起動時に CREATE TABLE IF NOT EXISTS と、追加された項目の ADD COLUMN だけを行う。項目の削除・型の変更・名前の変更は行わない（利用先でマイグレーションを書く）。
 * - 添付ファイル: データごとに許可（entity.attachments）。DB に保存し、拡張子の許可リスト・先頭バイトの照合・件数と大きさの上限・常に attachment で配信（CSP sandbox）。
 * - 通知: 画面の通知（未読の数・一覧）と、メール / Slack などへの送信待ち（outbox）。送信は deliver を渡して flushOutbox() を定期実行する（失敗は再試行、記録が残る）。
 * - 承認フロー: 状態の項目は画面・API の更新では変えられず、遷移（申請・承認・却下など）でだけ変わる。役割・複数人の承認・作成者本人の禁止・コメント・履歴・確定後の変更禁止（locked）。
 * - 多要素認証（TOTP）: 本人が認証アプリ（Google Authenticator など）を登録し、ログイン時にコードを求める。リカバリーコード 10 個・役割ごとの必須化・紛失時の管理者リセット。
 * 複数台構成・外部サービスへの実際の送信（deliver の中身）・帳票は含まない（別の部品と組み合わせる）。
 */
import { createHash, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { attachmentsOf, can, normalizeSpec, validateRecord, type Action, type AppSpec, type Entity, type NormalizedSpec, type Value } from './appSpec';
import { checkFile, contentDisposition, FILE_TYPES, extensionOf, safeFilename } from './appFiles';
import { availableTransitions, renderTemplate } from './appWorkflow';
import { createMfa, ensureMfaSchema } from './appMfa';
import { encodeQr, qrToSvg } from './qrCode';
import { createAccounts, ensureAccountSchema, hashPassword, normalizeEmail, USERNAME_RE, validatePassword, verifyPassword, type MailKind } from './appAccounts';
import { CSS, dashboard, errorPage, forgotPage, formPage, layout, listPage, loginMfaPage, loginPage, mfaEnrollPage, mfaPage, notificationsPage, passwordPage, recoveryPage, resetPage, userFormPage, usersPage, type Ctx, type NotificationRow, type RefLabels, type UserRow } from './appUi';

export { SpecError, normalizeSpec, validateRecord, type AppSpec } from './appSpec';
export { hashPassword, validatePassword, verifyPassword } from './appAccounts';
export type AppOptions = {
  spec: AppSpec;
  db: DatabaseSync;
  /** セッションの CSRF トークンを作る秘密（32 文字以上）。環境変数から渡す。 */
  secret: string;
  /** ユーザーが 1 人もいないときに作る admin の初期パスワード（10 文字以上）。 */
  adminPassword?: string;
  /** HTTPS で配信するとき true（Cookie に Secure を付ける）。 */
  secureCookie?: boolean;
  sessionHours?: number;
  /** 1 ページの件数の上限（既定 100）。 */
  maxLimit?: number;
  /** 通知の送信（メール・Slack など）。outbox に溜めたものを flushOutbox() が 1 件ずつ渡す。投げたら失敗として再試行される。 */
  deliver?: (message: OutboxMessage) => void | Promise<void>;
  /** 通知のリンクを絶対 URL にするときの基準（https://app.example.com）。 */
  baseUrl?: string;
  /** 1 通の送信を試す回数の上限（既定 5）。 */
  maxDeliveryAttempts?: number;
  /** 多要素認証。requiredRoles の役割は、登録するまでほかの画面を使えない。issuer は認証アプリに出る名前（既定はシステム名）。 */
  mfa?: { requiredRoles?: readonly string[]; issuer?: string };
  /** 時刻（ミリ秒）。テスト用。 */
  clock?: () => number;
};
/** kind: notification（業務の通知）/ password_reset / invite（link はトークンを含む。ログに出さない）。 */
export type OutboxMessage = { kind: 'notification' | MailKind; to: { username: string; email: string | null; role: string }; subject: string; body: string; link: string };
export type AppInstance = {
  handle: (req: Request) => Promise<Response>;
  /** ユーザーを追加する（初回の管理者・テスト・取り込み用）。画面と API からは管理者が追加できる。 */
  addUser: (username: string, password: string, role: string, email?: string, options?: { mustChange?: boolean }) => void;
  /** outbox の未送信・失敗（上限未満）を deliver へ渡す。cron などから定期的に呼ぶ。同時に 2 つは走らない。 */
  flushOutbox: (limit?: number) => Promise<{ sent: number; failed: number }>;
  /** リクエストの大きさの上限（バイト）。サーバーの接続部分でこの値まで読み込む（添付があるデータは大きくなる）。 */
  maxBodyBytes: number;
  /** リクエストのログイン中のユーザー（未ログインは null）。仕様で表せない独自の処理を handle の外側に足すときに使う。 */
  /** 多要素認証の確認が済んでいないログイン途中のセッションは null（認証済みではない）。 */
  authenticate: (req: Request) => { id: number; username: string; role: string; csrf: string; mustChangePassword: boolean; mfaEnabled: boolean } | null;
  /** サーバー側からの多要素認証のリセット（管理者が 1 人だけで端末をなくしたときなど）。登録を消し、ログインを解除する。 */
  resetMfa: (username: string) => boolean;
  /** データごとの操作の可否（独自の処理でも同じ権限で判定する）。 */
  can: (role: string, entity: string, action: Action) => boolean;
  spec: NormalizedSpec;
};

type Row = Record<string, unknown>;
const NO_BODY = new Set(['GET', 'HEAD', 'OPTIONS']);
const MAX_BODY = 1_000_000;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const DUMMY = hashPassword('dummy-password-for-timing');

/** 仕様から作られるテーブルの定義（確認用）。 */
export function schemaSql(specInput: AppSpec): string {
  const spec = normalizeSpec(specInput);
  const type = (t: string) => (t === 'int' || t === 'bool' || t === 'ref' ? 'INTEGER' : t === 'number' ? 'REAL' : 'TEXT');
  return spec.entities
    .map((e) => `CREATE TABLE IF NOT EXISTS t_${e.name} (id INTEGER PRIMARY KEY AUTOINCREMENT, ${e.fields.map((f) => `${f.name} ${type(f.type)}${f.type === 'ref' ? ` REFERENCES t_${f.ref}(id) ON DELETE RESTRICT` : ''}`).join(', ')}, revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT);`)
    .join('\n');
}

export function createApp(opts: AppOptions): AppInstance {
  const spec = normalizeSpec(opts.spec);
  if (!opts.secret || opts.secret.length < 32) throw new Error('secret は 32 文字以上にしてください');
  const db = opts.db;
  const maxLimit = opts.maxLimit ?? 100;
  const ttl = (opts.sessionHours ?? 12) * 3600_000;
  const now = () => new Date().toISOString();
  const byName = new Map(spec.entities.map((e) => [e.name, e]));

  // ---- スキーマ（追加だけ自動で行う）
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, username TEXT, action TEXT NOT NULL, entity TEXT, record_id INTEGER, detail TEXT);
CREATE TABLE IF NOT EXISTS attachments (id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, record_id INTEGER NOT NULL, filename TEXT NOT NULL, content_type TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, data BLOB NOT NULL, uploaded_by TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS i_attachments_record ON attachments(entity, record_id);
CREATE TABLE IF NOT EXISTS approvals (id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, record_id INTEGER NOT NULL, transition TEXT NOT NULL, username TEXT NOT NULL, comment TEXT, at TEXT NOT NULL, UNIQUE (entity, record_id, transition, username));
CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, record_id INTEGER NOT NULL, transition TEXT NOT NULL, from_state TEXT NOT NULL, to_state TEXT NOT NULL, actor TEXT NOT NULL, comment TEXT, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS i_history_record ON history(entity, record_id);
CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, message TEXT NOT NULL, link TEXT NOT NULL, read_at TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS i_notifications_user ON notifications(user_id, read_at);
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, email TEXT, role TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, link TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at TEXT NOT NULL, sent_at TEXT);`);
  ensureAccountSchema(db);
  ensureMfaSchema(db);
  for (const r of opts.mfa?.requiredRoles ?? []) if (!spec.roles.some((x) => x.name === r)) throw new Error(`mfa.requiredRoles に存在しない役割があります: ${r}`);
  db.exec(schemaSql(opts.spec));
  for (const e of spec.entities) {
    const have = new Set((db.prepare(`PRAGMA table_info(t_${e.name})`).all() as Row[]).map((r) => String(r.name)));
    for (const f of e.fields) {
      if (!have.has(f.name)) {
        const t = f.type === 'int' || f.type === 'bool' || f.type === 'ref' ? 'INTEGER' : f.type === 'number' ? 'REAL' : 'TEXT';
        db.exec(`ALTER TABLE t_${e.name} ADD COLUMN ${f.name} ${t}${f.type === 'ref' ? ` REFERENCES t_${f.ref}(id)` : ''}`);
      }
      if (f.unique) db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS u_${e.name}_${f.name} ON t_${e.name}(${f.name})`);
      if (f.type === 'ref') db.exec(`CREATE INDEX IF NOT EXISTS i_${e.name}_${f.name} ON t_${e.name}(${f.name})`);
    }
  }
  db.exec('DELETE FROM sessions WHERE expires_at < ' + Date.now());

  const addUser = (username: string, password: string, role: string, email?: string, options: { mustChange?: boolean } = {}) => {
    const mail = normalizeEmail(email);
    if (!mail.ok) throw new Error('メールアドレスの形式が正しくありません');
    if (!USERNAME_RE.test(username)) throw new Error('ユーザー名は英数字と . _ @ - の 3〜64 文字にしてください');
    const bad = validatePassword(password, username);
    if (bad) throw new Error(bad);
    if (!spec.roles.some((r) => r.name === role)) throw new Error(`存在しない役割です: ${role}`);
    if (mail.value && db.prepare('SELECT 1 FROM users WHERE lower(email) = ?').get(mail.value)) throw new Error('このメールアドレスはすでに使われています');
    db.prepare('INSERT INTO users (username, password_hash, role, active, created_at, email, must_change, password_changed_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?)').run(username, hashPassword(password), role, now(), mail.value, options.mustChange ? 1 : 0, now());
  };
  if ((db.prepare('SELECT COUNT(*) AS n FROM users').get() as Row).n === 0) {
    if (!opts.adminPassword) throw new Error('ユーザーがいません。adminPassword（10 文字以上）を渡してください');
    addUser('admin', opts.adminPassword, 'admin');
  }

  // ---- 補助
  const security = { 'content-security-policy': "default-src 'none'; style-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'cache-control': 'no-store' };
  const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { ...security, 'content-type': 'application/json; charset=utf-8', ...headers } });
  const html = (status: number, body: string, headers: Record<string, string> = {}) => new Response(body, { status, headers: { ...security, 'content-type': 'text/html; charset=utf-8', ...headers } });
  const redirect = (to: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { ...security, location: to, ...headers } });
  const apiError = (status: number, code: string, message: string, fields?: Record<string, string>) => json(status, { error: { code, message, ...(fields ? { fields } : {}) } });
  const cookieOf = (req: Request, name: string) => req.headers.get('cookie')?.split(/;\s*/).map((p) => p.split('=') as [string, string]).find(([k]) => k === name)?.[1];
  const setCookie = (value: string, maxAge: number) => `sid=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${opts.secureCookie ? '; Secure' : ''}`;
  const csrfOf = (token: string) => createHmac('sha256', opts.secret).update(token).digest('hex');
  const audit = (user: string | null, action: string, entity: string | null, id: number | null, detail?: unknown) =>
    db.prepare('INSERT INTO audit (at, username, action, entity, record_id, detail) VALUES (?, ?, ?, ?, ?, ?)').run(now(), user, action, entity, id, detail === undefined ? null : JSON.stringify(detail));

  const mfa = createMfa({ db, appSecret: opts.secret, now, clock: opts.clock, issuer: (opts.mfa?.issuer ?? spec.name).replace(/[:\r\n]/g, ' '), audit: (actor, action, targetId, detail) => audit(actor, action, 'users', targetId, detail) });
  const PENDING_MS = 5 * 60_000; // パスワードの確認から、多要素認証のコードを入れるまでの猶予
  type Session = { token: string; user: { id: number; username: string; role: string; mustChange: boolean }; csrf: string };
  const lookup = (req: Request, mfaOk: 0 | 1): Session | null => {
    const token = cookieOf(req, 'sid');
    if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
    const row = db.prepare('SELECT u.id, u.username, u.role, u.active, u.must_change, s.expires_at, s.mfa_ok FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sha256(token)) as Row | undefined;
    if (!row || Number(row.expires_at) < Date.now() || !row.active || Number(row.mfa_ok) !== mfaOk) return null;
    return { token, user: { id: Number(row.id), username: String(row.username), role: String(row.role), mustChange: row.must_change === 1 }, csrf: csrfOf(token) };
  };
  /** 認証済み（多要素認証も済み）のセッション。 */
  const sessionOf = (req: Request): Session | null => lookup(req, 1);
  /** パスワードは確認済みで、多要素認証のコードを待っているセッション。 */
  const mfaPendingOf = (req: Request): Session | null => lookup(req, 0);
  const pendingTries = new Map<string, number>();
  const failures = new Map<string, { n: number; until: number }>();
  const login = (username: string, password: string): { ok: true; token: string; mfa: boolean } | { ok: false; status: number; message: string } => {
    const key = username.toLowerCase();
    const f = failures.get(key);
    if (f && f.until > Date.now()) return { ok: false, status: 429, message: '失敗が続いたため、しばらくしてからやり直してください' };
    const u = db.prepare('SELECT id, password_hash, active FROM users WHERE username = ?').get(username) as Row | undefined;
    const good = verifyPassword(password, u ? String(u.password_hash) : DUMMY) && !!u && !!u.active;
    if (!good) {
      const n = (f?.n ?? 0) + 1;
      failures.set(key, { n, until: n >= 5 ? Date.now() + 15 * 60_000 : 0 });
      return { ok: false, status: 401, message: 'ユーザー名かパスワードが違います' };
    }
    failures.delete(key);
    const token = randomBytes(32).toString('hex');
    if (mfa.isEnabled(Number(u!.id))) {
      // 多要素認証が有効なら、コードの確認が済むまでは「途中のセッション」（何も使えない・5 分で切れる）
      if (pendingTries.size > 10_000) pendingTries.clear(); // 途中のセッションの試行回数の記録が増え続けないように
      db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, mfa_ok) VALUES (?, ?, ?, 0)').run(sha256(token), Number(u!.id), Date.now() + PENDING_MS);
      audit(username, 'login_password_ok', null, null, { mfa: 'pending' });
      return { ok: true, token, mfa: true };
    }
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), Number(u!.id), Date.now() + ttl);
    audit(username, 'login', null, null);
    return { ok: true, token, mfa: false };
  };

  // ---- ユーザー管理・パスワード再設定
  const canMail = !!opts.deliver && !!opts.baseUrl; // 再設定・招待のメールを出せる構成（リンクは baseUrl から作る。Host ヘッダーは使わない）
  const MAIL: Record<MailKind, { subject: string; body: () => string }> = {
    password_reset: { subject: `[${spec.name}] パスワードの再設定`, body: () => `${spec.name} のパスワード再設定の依頼を受け付けました。\n下のリンクから 30 分以内に新しいパスワードを設定してください。\n心当たりがない場合は、このメールを破棄してください（パスワードは変わりません）。` },
    invite: { subject: `[${spec.name}] 利用開始のご案内`, body: () => `${spec.name} に招待されました。\n下のリンクから 72 時間以内にパスワードを設定してください。` },
  };
  const accounts = createAccounts({
    db,
    roles: spec.roles.map((r) => r.name),
    now,
    audit: (actor, action, targetId, detail) => audit(actor, action, 'users', targetId, detail),
    mail: canMail
      ? (to, kind, linkPath) => {
          // リンクにトークンが入る。送信できたら flushOutbox が本文とリンクを消す（sensitive）
          db.prepare("INSERT INTO outbox (username, email, role, subject, body, link, kind, sensitive, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)").run(to.username, to.email, to.role, MAIL[kind].subject, MAIL[kind].body(), linkPath, kind, now());
        }
      : undefined,
  });
  accounts.purge();

  const text = (f: Entity['fields'][number]) => f.searchable ?? (f.type === 'text' || f.type === 'email' || f.type === 'enum');
  const outRow = (e: Entity, r: Row): Row => {
    const o: Row = { id: r.id };
    for (const f of e.fields) o[f.name] = f.type === 'bool' ? r[f.name] === 1 : (r[f.name] ?? null);
    return { ...o, revision: r.revision, created_at: r.created_at, updated_at: r.updated_at, created_by: r.created_by ?? null };
  };
  type Query = { q: string; sort: string; order: 'asc' | 'desc'; page: number; limit: number; filters: [string, Value][] };
  const parseQuery = (e: Entity, sp: URLSearchParams): Query => {
    const sortable = new Set(['id', 'created_at', 'updated_at', ...e.fields.map((f) => f.name)]);
    const sort = sp.get('sort') ?? 'id';
    const filters: [string, Value][] = [];
    for (const [k, v] of sp) {
      if (!k.startsWith('f.')) continue;
      const f = e.fields.find((x) => x.name === k.slice(2));
      if (f) filters.push([f.name, f.type === 'bool' ? (v === 'true' || v === '1' ? 1 : 0) : f.type === 'int' || f.type === 'number' || f.type === 'ref' ? Number(v) : v]);
    }
    const intOf = (v: string | null, d: number) => (v && /^\d{1,9}$/.test(v) ? Math.max(1, Number(v)) : d);
    return { q: (sp.get('q') ?? '').slice(0, 100), sort: sortable.has(sort) ? sort : 'id', order: sp.get('order') === 'desc' ? 'desc' : 'asc', page: intOf(sp.get('page'), 1), limit: Math.min(intOf(sp.get('limit'), 20), maxLimit), filters };
  };
  const search = (e: Entity, q: Query, paged = true) => {
    const where: string[] = [];
    const args: Value[] = [];
    if (q.q) {
      const cols = e.fields.filter(text);
      if (cols.length) {
        where.push(`(${cols.map((f) => `${f.name} LIKE ? ESCAPE '\\'`).join(' OR ')})`);
        for (const _ of cols) args.push(`%${q.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      }
    }
    for (const [k, v] of q.filters) {
      where.push(`${k} = ?`);
      args.push(Number.isNaN(v) ? null : v);
    }
    const w = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    const total = Number((db.prepare(`SELECT COUNT(*) AS n FROM t_${e.name}${w}`).get(...args) as Row).n);
    const rows = db.prepare(`SELECT * FROM t_${e.name}${w} ORDER BY ${q.sort} ${q.order === 'desc' ? 'DESC' : 'ASC'}, id ASC${paged ? ' LIMIT ? OFFSET ?' : ' LIMIT 50000'}`).all(...args, ...(paged ? [q.limit, (q.page - 1) * q.limit] : [])) as Row[];
    return { total, rows };
  };
  const label = (e: Entity, r: Row) => (e.display && r[e.display] !== null ? String(r[e.display]) : `#${r.id}`);
  const refLabels = (e: Entity, rows: readonly Row[]): RefLabels => {
    const out: RefLabels = {};
    for (const f of e.fields.filter((x) => x.type === 'ref')) {
      const ids = [...new Set(rows.map((r) => r[f.name]).filter((v) => v !== null && v !== undefined))] as number[];
      const target = byName.get(f.ref!)!;
      const m = new Map<number, string>();
      if (ids.length) for (const r of db.prepare(`SELECT * FROM t_${target.name} WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids) as Row[]) m.set(Number(r.id), label(target, r));
      out[f.name] = m;
    }
    return out;
  };
  const refOptions = (e: Entity) => Object.fromEntries(e.fields.filter((f) => f.type === 'ref').map((f) => { const t = byName.get(f.ref!)!; return [f.name, (db.prepare(`SELECT * FROM t_${t.name} ORDER BY id LIMIT 500`).all() as Row[]).map((r) => ({ id: Number(r.id), label: label(t, r) }))]; }));
  const getRow = (e: Entity, id: number) => db.prepare(`SELECT * FROM t_${e.name} WHERE id = ?`).get(id) as Row | undefined;

  type Result = { ok: true; row: Row } | { ok: false; status: number; code: string; message: string; fields?: Record<string, string> };
  const dbFail = (err: unknown): Result => {
    const m = String((err as Error).message);
    if (/UNIQUE/i.test(m)) return { ok: false, status: 409, code: 'conflict', message: '同じ値がすでに登録されています', fields: { [m.match(/\.(\w+)$/)?.[1] ?? '_']: '同じ値がすでに登録されています' } };
    if (/FOREIGN KEY/i.test(m)) return { ok: false, status: 409, code: 'in_use', message: '参照先がないか、ほかのデータから参照されているため操作できません' };
    throw err;
  };
  const tx = <T>(fn: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };
  const stateOf = (e: Entity, r: Row) => (e.workflow ? String(r[e.workflow.field] ?? '') : null);
  const isLocked = (e: Entity, r: Row) => !!e.workflow?.locked?.includes(String(r[e.workflow.field]));
  const LOCKED: Result = { ok: false, status: 409, code: 'locked', message: 'この状態のデータは変更できません（承認フローの操作だけ行えます）' };
  const STALE: Result = { ok: false, status: 409, code: 'stale', message: '別の人が先に更新しました。読み込み直してください' };

  /** 承認の途中で内容（項目・添付）が変わったら、それまでの承認は取り消す（別の内容を承認させないため）。履歴に残す。 */
  const resetApprovals = (e: Entity, row: Row, actor: string) => {
    if (!e.workflow) return;
    const r = db.prepare('DELETE FROM approvals WHERE entity = ? AND record_id = ?').run(e.name, Number(row.id));
    if (Number(r.changes) > 0) {
      const state = String(row[e.workflow.field]);
      db.prepare('INSERT INTO history (entity, record_id, transition, from_state, to_state, actor, comment, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(e.name, Number(row.id), '承認の取り消し', state, state, actor, '内容が変更されたため、これまでの承認は取り消されました', now());
    }
  };

  // ---- 通知（画面の通知 + 送信待ち）
  const emit = (e: Entity, event: string, row: Row, actor: string, comment = '') => {
    for (const rule of (e.notify ?? []).filter((n) => n.on === event)) {
      const vars: Record<string, string | number> = { id: Number(row.id), actor, entity: e.label ?? e.name, state: stateOf(e, row) ?? '', comment };
      for (const f of e.fields) vars[f.name] = f.type === 'bool' ? (row[f.name] ? 'はい' : 'いいえ') : String(row[f.name] ?? '');
      const message = renderTemplate(rule.message, vars);
      const roles = rule.to.filter((r) => r !== 'creator');
      const users = new Map<string, Row>();
      if (roles.length) for (const u of db.prepare(`SELECT id, username, role, email FROM users WHERE active = 1 AND role IN (${roles.map(() => '?').join(',')})`).all(...roles) as Row[]) users.set(String(u.username), u);
      if (rule.to.includes('creator') && row.created_by) {
        const u = db.prepare('SELECT id, username, role, email FROM users WHERE active = 1 AND username = ?').get(String(row.created_by)) as Row | undefined;
        if (u) users.set(String(u.username), u);
      }
      users.delete(actor); // 操作した本人には送らない
      const link = `/app/${e.name}/${row.id}`;
      for (const u of users.values()) {
        db.prepare('INSERT INTO notifications (user_id, message, link, created_at) VALUES (?, ?, ?, ?)').run(Number(u.id), message, link, now());
        if (opts.deliver) db.prepare('INSERT INTO outbox (username, email, role, subject, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(String(u.username), (u.email as string | null) ?? null, String(u.role), `[${spec.name}] ${e.label ?? e.name}`, message, link, now());
      }
    }
  };
  const maxAttempts = opts.maxDeliveryAttempts ?? 5;
  let flushing = false;
  const flushOutbox = async (limit = 50) => {
    const out = { sent: 0, failed: 0 };
    if (!opts.deliver || flushing) return out;
    flushing = true;
    try {
      const rows = db.prepare("SELECT * FROM outbox WHERE status IN ('pending', 'failed') AND attempts < ? ORDER BY id LIMIT ?").all(maxAttempts, Math.max(1, Math.floor(limit))) as Row[];
      for (const r of rows) {
        try {
          await opts.deliver({ kind: String(r.kind ?? 'notification') as OutboxMessage['kind'], to: { username: String(r.username), email: (r.email as string | null) ?? null, role: String(r.role) }, subject: String(r.subject), body: String(r.body), link: `${(opts.baseUrl ?? '').replace(/\/+$/, '')}${r.link}` });
          db.prepare("UPDATE outbox SET status = 'sent', attempts = attempts + 1, sent_at = ?, last_error = NULL WHERE id = ?").run(now(), Number(r.id));
          if (r.sensitive === 1) db.prepare("UPDATE outbox SET body = '[削除済み]', link = '[削除済み]' WHERE id = ?").run(Number(r.id)); // 送れたらトークン入りのリンクを残さない
          out.sent++;
        } catch (err) {
          db.prepare("UPDATE outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?").run(String((err as Error)?.message ?? err).slice(0, 200), Number(r.id));
          out.failed++;
        }
      }
    } finally {
      flushing = false;
    }
    db.prepare("UPDATE outbox SET body = '[削除済み]', link = '[削除済み]' WHERE sensitive = 1 AND link <> '[削除済み]' AND created_at < ?").run(new Date(Date.now() - 4 * 86_400_000).toISOString()); // 期限切れのリンクは送れなかったものも消す
    return out;
  };

  // ---- データの作成・更新・削除
  const create = (e: Entity, s: Session, raw: Row): Result => {
    let input = raw;
    if (e.workflow) {
      const f = e.workflow.field;
      if (input[f] !== undefined && input[f] !== null && input[f] !== '' && input[f] !== e.workflow.initial) return { ok: false, status: 422, code: 'invalid', message: '入力に誤りがあります', fields: { [f]: '最初の状態は承認フローで決まります' } };
      input = { ...input, [f]: e.workflow.initial };
    }
    const { values, errors } = validateRecord(e, input, 'create');
    if (Object.keys(errors).length) return { ok: false, status: 422, code: 'invalid', message: '入力に誤りがあります', fields: errors };
    const cols = Object.keys(values);
    try {
      return tx(() => {
        const r = db.prepare(`INSERT INTO t_${e.name} (${[...cols, 'revision', 'created_at', 'updated_at', 'created_by'].join(', ')}) VALUES (${[...cols, 0, 0, 0, 0].map(() => '?').join(', ')})`).run(...cols.map((c) => values[c]!), 1, now(), now(), s.user.username);
        const row = getRow(e, Number(r.lastInsertRowid))!;
        audit(s.user.username, 'create', e.name, Number(row.id), values);
        emit(e, 'create', row, s.user.username);
        return { ok: true as const, row };
      });
    } catch (err) {
      return dbFail(err);
    }
  };
  const update = (e: Entity, s: Session, id: number, revision: unknown, raw: Row): Result => {
    const cur = getRow(e, id);
    if (!cur) return { ok: false, status: 404, code: 'not_found', message: '見つかりません' };
    if (typeof revision !== 'number' && !(typeof revision === 'string' && /^\d+$/.test(revision))) return { ok: false, status: 422, code: 'invalid', message: 'revision が必要です（読み込んだときの値）' };
    if (Number(revision) !== Number(cur.revision)) return STALE;
    if (isLocked(e, cur)) return LOCKED;
    let input = raw;
    if (e.workflow && Object.prototype.hasOwnProperty.call(input, e.workflow.field)) {
      const { [e.workflow.field]: given, ...rest } = input;
      if (given !== undefined && given !== null && given !== '' && given !== cur[e.workflow.field]) return { ok: false, status: 422, code: 'invalid', message: '入力に誤りがあります', fields: { [e.workflow.field]: '状態は承認フローの操作で変更してください' } };
      input = rest;
    }
    const { values, errors } = validateRecord(e, input, 'update');
    if (Object.keys(errors).length) return { ok: false, status: 422, code: 'invalid', message: '入力に誤りがあります', fields: errors };
    const cols = Object.keys(values);
    try {
      return tx(() => {
        const r = db.prepare(`UPDATE t_${e.name} SET ${[...cols.map((c) => `${c} = ?`), 'revision = revision + 1', 'updated_at = ?'].join(', ')} WHERE id = ? AND revision = ?`).run(...cols.map((c) => values[c]!), now(), id, Number(revision));
        if (r.changes === 0) return STALE;
        audit(s.user.username, 'update', e.name, id, values);
        const row = getRow(e, id)!;
        resetApprovals(e, row, s.user.username);
        emit(e, 'update', row, s.user.username);
        return { ok: true as const, row };
      });
    } catch (err) {
      return dbFail(err);
    }
  };
  const remove = (e: Entity, s: Session, id: number, revision: unknown): Result => {
    const cur = getRow(e, id);
    if (!cur) return { ok: false, status: 404, code: 'not_found', message: '見つかりません' };
    if (revision !== undefined && Number(revision) !== Number(cur.revision)) return STALE;
    if (isLocked(e, cur)) return LOCKED;
    try {
      return tx(() => {
        db.prepare(`DELETE FROM t_${e.name} WHERE id = ?`).run(id);
        for (const t of ['attachments', 'approvals', 'history']) db.prepare(`DELETE FROM ${t} WHERE entity = ? AND record_id = ?`).run(e.name, id);
        audit(s.user.username, 'delete', e.name, id, outRow(e, cur));
        emit(e, 'delete', cur, s.user.username);
        return { ok: true as const, row: cur };
      });
    } catch (err) {
      return dbFail(err);
    }
  };

  // ---- 承認フロー
  type Moved = Result | { ok: true; row: Row; pending: { have: number; need: number } };
  const transition = (e: Entity, s: Session, id: number, name: string, revision: unknown, commentRaw: unknown): Moved => {
    const wf = e.workflow;
    const t = wf?.transitions.find((x) => x.name === name);
    if (!wf || !t) return { ok: false, status: 404, code: 'not_found', message: '存在しない操作です' };
    const cur = getRow(e, id);
    if (!cur) return { ok: false, status: 404, code: 'not_found', message: '見つかりません' };
    if (!t.roles.includes(s.user.role)) return { ok: false, status: 403, code: 'forbidden', message: 'この操作は許可されていません' };
    if (typeof revision !== 'number' && !(typeof revision === 'string' && /^\d+$/.test(revision))) return { ok: false, status: 422, code: 'invalid', message: 'revision が必要です（読み込んだときの値）' };
    if (Number(revision) !== Number(cur.revision)) return STALE;
    const state = String(cur[wf.field]);
    if (!t.from.includes(state)) return { ok: false, status: 409, code: 'bad_state', message: `いまの状態（${state}）ではこの操作はできません` };
    if (t.notSelf && cur.created_by === s.user.username) return { ok: false, status: 403, code: 'self', message: '自分が作成したデータは、自分では実行できません' };
    const comment = t.comment === 'none' ? '' : typeof commentRaw === 'string' ? commentRaw.trim() : '';
    if (t.comment === 'required' && !comment) return { ok: false, status: 422, code: 'invalid', message: '入力に誤りがあります', fields: { comment: '必須です' } };
    if ([...comment].length > 1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(comment)) return { ok: false, status: 422, code: 'invalid', message: '入力に誤りがあります', fields: { comment: '1000 文字以内で、使えない文字を含めないでください' } };
    const need = t.approvals ?? 1;
    return tx((): Moved => {
      if (need > 1) {
        const dup = db.prepare('SELECT 1 FROM approvals WHERE entity = ? AND record_id = ? AND transition = ? AND username = ?').get(e.name, id, name, s.user.username);
        if (dup) return { ok: false, status: 409, code: 'already', message: 'この操作はすでに実行済みです（別の人の実行が必要です）' };
        db.prepare('INSERT INTO approvals (entity, record_id, transition, username, comment, at) VALUES (?, ?, ?, ?, ?, ?)').run(e.name, id, name, s.user.username, comment || null, now());
        const have = Number((db.prepare('SELECT COUNT(*) AS n FROM approvals WHERE entity = ? AND record_id = ? AND transition = ?').get(e.name, id, name) as Row).n);
        if (have < need) {
          db.prepare('INSERT INTO history (entity, record_id, transition, from_state, to_state, actor, comment, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(e.name, id, `${name}（${have}/${need}）`, state, state, s.user.username, comment || null, now());
          audit(s.user.username, 'transition', e.name, id, { transition: name, have, need });
          return { ok: true, row: cur, pending: { have, need } };
        }
      }
      const r = db.prepare(`UPDATE t_${e.name} SET ${wf.field} = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?`).run(t.to, now(), id, Number(revision));
      if (r.changes === 0) return STALE;
      db.prepare('DELETE FROM approvals WHERE entity = ? AND record_id = ?').run(e.name, id);
      db.prepare('INSERT INTO history (entity, record_id, transition, from_state, to_state, actor, comment, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(e.name, id, name, state, t.to, s.user.username, comment || null, now());
      audit(s.user.username, 'transition', e.name, id, { transition: name, from: state, to: t.to });
      const row = getRow(e, id)!;
      emit(e, `transition:${name}`, row, s.user.username, comment);
      return { ok: true, row };
    });
  };
  const historyOf = (e: Entity, id: number) => db.prepare('SELECT transition, from_state, to_state, actor, comment, at FROM history WHERE entity = ? AND record_id = ? ORDER BY id').all(e.name, id) as Row[];
  const pendingOf = (e: Entity, id: number) => {
    const out: { transition: string; label: string; users: string[]; need: number }[] = [];
    for (const t of (e.workflow?.transitions ?? []).filter((x) => (x.approvals ?? 1) > 1)) {
      const users = (db.prepare('SELECT username FROM approvals WHERE entity = ? AND record_id = ? AND transition = ? ORDER BY id').all(e.name, id, t.name) as Row[]).map((r) => String(r.username));
      if (users.length) out.push({ transition: t.name, label: t.label ?? t.name, users, need: t.approvals! });
    }
    return out;
  };

  // ---- 添付ファイル
  const filesOf = (e: Entity, id: number) => db.prepare('SELECT id, filename, content_type, size, uploaded_by, created_at FROM attachments WHERE entity = ? AND record_id = ? ORDER BY id').all(e.name, id) as Row[];
  const attach = (e: Entity, s: Session, id: number, file: { name: string; bytes: Uint8Array } | undefined): Result & { file?: Row } => {
    const at = attachmentsOf(e);
    if (!at) return { ok: false, status: 404, code: 'not_found', message: 'このデータには添付できません' };
    const cur = getRow(e, id);
    if (!cur) return { ok: false, status: 404, code: 'not_found', message: '見つかりません' };
    if (isLocked(e, cur)) return LOCKED;
    if (!file) return { ok: false, status: 422, code: 'invalid', message: 'file（ファイル）を送ってください' };
    if (file.bytes.length > at.maxBytes) return { ok: false, status: 413, code: 'too_large', message: `ファイルは ${Math.floor(at.maxBytes / 1000)}KB 以下にしてください` };
    const name = safeFilename(file.name);
    if (!name) return { ok: false, status: 422, code: 'invalid', message: 'ファイル名が正しくありません（拡張子が必要です）' };
    const checked = checkFile(name, file.bytes, at.extensions);
    if (!checked.ok) return { ok: false, status: 422, code: 'invalid_file', message: checked.error };
    return tx(() => {
      if (Number((db.prepare('SELECT COUNT(*) AS n FROM attachments WHERE entity = ? AND record_id = ?').get(e.name, id) as Row).n) >= at.maxFiles) return { ok: false as const, status: 409, code: 'too_many', message: `添付できるのは ${at.maxFiles} 件までです` };
      const sum = createHash('sha256').update(file.bytes).digest('hex');
      const r = db.prepare('INSERT INTO attachments (entity, record_id, filename, content_type, size, sha256, data, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(e.name, id, name, checked.mime, file.bytes.length, sum, file.bytes, s.user.username, now());
      audit(s.user.username, 'attach', e.name, id, { filename: name, size: file.bytes.length, sha256: sum });
      resetApprovals(e, cur, s.user.username);
      return { ok: true as const, row: cur, file: { id: Number(r.lastInsertRowid), filename: name, size: file.bytes.length, content_type: checked.mime } };
    });
  };
  const detach = (e: Entity, s: Session, id: number, fid: number): Result => {
    const cur = getRow(e, id);
    if (!cur) return { ok: false, status: 404, code: 'not_found', message: '見つかりません' };
    if (isLocked(e, cur)) return LOCKED;
    const f = db.prepare('SELECT filename FROM attachments WHERE id = ? AND entity = ? AND record_id = ?').get(fid, e.name, id) as Row | undefined;
    if (!f) return { ok: false, status: 404, code: 'not_found', message: 'ファイルが見つかりません' };
    return tx(() => {
      db.prepare('DELETE FROM attachments WHERE id = ?').run(fid);
      audit(s.user.username, 'detach', e.name, id, { filename: f.filename });
      resetApprovals(e, cur, s.user.username);
      return { ok: true as const, row: cur };
    });
  };
  const download = (e: Entity, id: number, fid: number, username: string): Response | null => {
    const f = db.prepare('SELECT filename, data FROM attachments WHERE id = ? AND entity = ? AND record_id = ?').get(fid, e.name, id) as Row | undefined;
    if (!f) return null;
    const name = String(f.filename);
    const bytes = new Uint8Array(f.data as Uint8Array);
    audit(username, 'download', e.name, id, { file_id: fid, filename: name });
    // 保存時に検査した拡張子から型を決める。常に attachment・sandbox で配信し、ブラウザ内で実行させない
    return new Response(bytes, { headers: { ...security, 'content-security-policy': "default-src 'none'; sandbox", 'content-type': FILE_TYPES[extensionOf(name)]?.mime ?? 'application/octet-stream', 'content-disposition': contentDisposition(name), 'content-length': String(bytes.length) } });
  };
  const csvCell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // 表計算ソフトでの数式実行を防ぐ
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const uploadCap = Math.max(0, ...spec.entities.map((e) => attachmentsOf(e)?.maxBytes ?? 0));
  const maxBodyBytes = Math.max(MAX_BODY, uploadCap + 200_000);
  type Body = { json?: Row; form?: URLSearchParams; file?: { name: string; bytes: Uint8Array }; error?: string };
  const readBody = async (req: Request): Promise<Body> => {
    const len = Number(req.headers.get('content-length') ?? 0);
    const type = req.headers.get('content-type') ?? '';
    if (type.includes('multipart/form-data')) {
      if (!uploadCap) return { error: 'ファイルは受け付けていません' };
      if (len > maxBodyBytes) return { error: '送信内容が大きすぎます' };
      let fd: FormData;
      try {
        fd = await req.formData();
      } catch {
        return { error: 'フォームの形式が不正です' };
      }
      const form = new URLSearchParams();
      let file: Body['file'];
      for (const [k, v] of fd.entries()) {
        if (typeof v === 'string') {
          if (v.length <= MAX_BODY) form.append(k, v);
        } else if (k === 'file' && !file) {
          if (v.size > maxBodyBytes) return { error: '送信内容が大きすぎます' };
          file = { name: v.name, bytes: new Uint8Array(await v.arrayBuffer()) };
        }
      }
      return { form, file };
    }
    if (len > MAX_BODY) return { error: '送信内容が大きすぎます' };
    const raw = await req.text();
    if (raw.length > MAX_BODY) return { error: '送信内容が大きすぎます' };
    if (type.includes('application/json')) {
      try {
        const v = (raw.trim() === '' ? {} : JSON.parse(raw)) as unknown;
        return v && typeof v === 'object' && !Array.isArray(v) ? { json: v as Row } : { error: 'JSON のオブジェクトを送ってください' };
      } catch {
        return { error: 'JSON が不正です' };
      }
    }
    if (type.includes('application/x-www-form-urlencoded')) return { form: new URLSearchParams(raw) };
    return raw === '' ? { json: {} } : { error: 'Content-Type は application/json か application/x-www-form-urlencoded にしてください' };
  };
  const formInput = (e: Entity, f: URLSearchParams): Row => {
    const o: Row = {};
    for (const fld of e.fields) {
      if (e.workflow?.field === fld.name) continue; // 状態は遷移でだけ変わる
      if (fld.type === 'bool') o[fld.name] = f.has(fld.name) ? 'true' : 'false';
      else if (f.has(fld.name)) o[fld.name] = f.get(fld.name);
    }
    return o;
  };
  const sameOrigin = (req: Request) => {
    const origin = req.headers.get('origin');
    if (!origin) return true; // ブラウザ以外（curl・サーバー間）。Cookie が必要な操作は SameSite=Strict と CSRF トークンで守る
    try {
      return new URL(origin).host === (req.headers.get('host') ?? new URL(req.url).host);
    } catch {
      return false;
    }
  };

  const qrSvg = (uri: string) => qrToSvg(encodeQr(uri, { ecc: 'M' }), { scale: 5, title: '認証アプリで読み取る QR コード' });
  const listUsers = () => accounts.list().map((u) => ({ ...u, mfa: mfa.isEnabled(u.id) }));

  const handle = async (req: Request): Promise<Response> => {
    try {
      const url = new URL(req.url);
      const path = url.pathname.replace(/\/+$/, '') || '/';
      const method = req.method.toUpperCase();
      const seg = path.split('/').filter(Boolean);
      if (method === 'GET' && path === '/assets/app.css') return new Response(CSS, { headers: { ...security, 'content-type': 'text/css; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
      if (method === 'GET' && path === '/healthz') return json(200, { ok: true });
      const isApi = seg[0] === 'api';
      const s = sessionOf(req);
      const pend = s ? null : mfaPendingOf(req);
      if (!NO_BODY.has(method) && !sameOrigin(req)) return isApi ? apiError(403, 'forbidden', '別のサイトからの送信は受け付けません') : html(403, layout(spec, 'エラー', '<h1>別のサイトからの送信は受け付けません</h1>'));
      if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) return apiError(405, 'method_not_allowed', '許可されていないメソッドです');
      const body = NO_BODY.has(method) ? {} : await readBody(req);
      if (body.error) return isApi ? apiError(400, 'bad_request', body.error) : html(400, layout(spec, 'エラー', `<h1>${body.error}</h1>`));
      const input = (body.json ?? Object.fromEntries(body.form ?? [])) as Row;
      const tokenOk = (given: unknown) => {
        const cur = s ?? pend;
        if (!cur || typeof given !== 'string') return false;
        const a = Buffer.from(given);
        const b = Buffer.from(cur.csrf);
        return a.length === b.length && timingSafeEqual(a, b);
      };

      // ---- ログイン・ログアウト
      if (method === 'POST' && (path === '/api/login' || path === '/login')) {
        const r = login(String(input.username ?? ''), String(input.password ?? ''));
        if (!r.ok) return isApi ? apiError(r.status, 'login_failed', r.message) : html(r.status, loginPage(spec, r.message, { canReset: canMail }));
        const cookie = { 'set-cookie': setCookie(r.token, (r.mfa ? PENDING_MS : ttl) / 1000) };
        if (r.mfa) return isApi ? json(200, { mfa_required: true, csrf: csrfOf(r.token) }, cookie) : redirect('/login/mfa', cookie); // コードの確認が済むまでは、何も使えない
        const user = db.prepare('SELECT username, role FROM users WHERE username = ?').get(String(input.username)) as Row;
        return isApi ? json(200, { user, csrf: csrfOf(r.token) }, cookie) : redirect('/app', cookie);
      }
      // ---- 多要素認証のコードの確認（パスワードは確認済みの、途中のセッションだけ）
      if (path === '/login/mfa' || path === '/api/login/mfa') {
        if (!pend) return isApi ? apiError(401, 'unauthorized', 'ログインが必要です') : redirect('/login');
        if (method === 'GET' && !isApi) return html(200, loginMfaPage(spec, pend.csrf));
        if (method !== 'POST') return apiError(405, 'method_not_allowed', '許可されていないメソッドです');
        if (!tokenOk(req.headers.get('x-csrf-token') ?? input._csrf)) return isApi ? apiError(403, 'csrf', 'CSRF トークンが正しくありません') : html(403, layout(spec, 'エラー', '<h1>画面の有効期限が切れました。最初からやり直してください</h1>'));
        const key = sha256(pend.token);
        const r = mfa.verify(pend.user.id, input.code);
        if (!r.ok) {
          const tries = (pendingTries.get(key) ?? 0) + 1;
          pendingTries.set(key, tries);
          if (tries >= 5 || r.status === 429) {
            // 1 回のログインで試せるのは 5 回まで。超えたらパスワードの入力からやり直し
            db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(key);
            pendingTries.delete(key);
            const clear = { 'set-cookie': setCookie('', 0) };
            return isApi ? apiError(401, 'mfa_restart', '失敗が続いたため、パスワードの入力からやり直してください', undefined) : html(401, loginPage(spec, '失敗が続いたため、最初からやり直してください', { canReset: canMail }), clear);
          }
          return isApi ? apiError(r.status, r.code, r.message) : html(r.status, loginMfaPage(spec, pend.csrf, r.message));
        }
        // 確認できたら、新しいセッションに切り替える（途中のセッションの ID は使い続けない）
        pendingTries.delete(key);
        db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(key);
        const token = randomBytes(32).toString('hex');
        db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, mfa_ok) VALUES (?, ?, ?, 1)').run(sha256(token), pend.user.id, Date.now() + ttl);
        audit(pend.user.username, 'login', null, null, { mfa: r.value.method });
        const cookie = { 'set-cookie': setCookie(token, ttl / 1000) };
        const user = { username: pend.user.username, role: pend.user.role };
        return isApi ? json(200, { user, csrf: csrfOf(token), recovery_remaining: r.value.recovery_remaining, method: r.value.method }, cookie) : redirect(r.value.method === 'recovery' ? '/app/mfa?recovery=1' : '/app', cookie);
      }
      if (method === 'POST' && (path === '/api/logout' || path === '/logout')) {
        // 他のサイトからのログアウト要求を受け付けない（トークンが正しいときだけ処理する）
        const cur = s ?? pend;
        if (cur && !tokenOk(req.headers.get('x-csrf-token') ?? input._csrf)) return isApi ? apiError(403, 'csrf', 'CSRF トークンが正しくありません') : html(403, layout(spec, 'エラー', '<h1>画面の有効期限が切れました。読み込み直してください</h1>', { user: cur.user, csrf: cur.csrf }));
        if (cur) {
          db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(cur.token));
          audit(cur.user.username, 'logout', null, null);
        }
        const clear = { 'set-cookie': setCookie('', 0) };
        return isApi ? json(200, { ok: true }, clear) : redirect('/login', clear);
      }
      // ---- パスワードの再設定（ログイン不要。依頼は登録の有無にかかわらず同じ応答）
      if (path === '/api/password-reset/request' && method === 'POST') {
        if (!canMail) return apiError(404, 'disabled', 'この機能は使えません');
        accounts.requestReset(input.identifier);
        return json(200, { ok: true });
      }
      if (path === '/api/password-reset/confirm' && method === 'POST') {
        const r = accounts.confirmReset(input.token, input.password);
        if (!r.ok) return apiError(r.status, r.code, r.message, r.fields);
        failures.delete(r.value.username.toLowerCase());
        return json(200, { ok: true });
      }
      if (path === '/forgot' && (method === 'GET' || method === 'POST')) {
        if (!canMail) return html(404, layout(spec, '見つかりません', '<h1>ページが見つかりません</h1>'));
        if (method === 'POST') accounts.requestReset(input.identifier);
        return html(200, forgotPage(spec, method === 'POST'));
      }
      if (path === '/reset' && method === 'GET') {
        const token = url.searchParams.get('token');
        // referrer-policy は標準の same-origin のまま（no-referrer にすると、ブラウザが送信時の Origin を null にして、フォームが拒否される）
        return html(200, resetPage(spec, accounts.checkToken(token) ? { token: token! } : {}));
      }
      if (path === '/reset' && method === 'POST') {
        const token = String(input.token ?? '');
        const r = accounts.confirmReset(token, input.password);
        if (r.ok) {
          failures.delete(r.value.username.toLowerCase());
          return html(200, resetPage(spec, { done: true }));
        }
        return html(r.status, resetPage(spec, r.code === 'invalid_token' ? { error: r.message } : { token, fieldError: r.fields?.password }));
      }
      if (method === 'GET' && path === '/login') return s ? redirect('/app') : pend ? redirect('/login/mfa') : html(200, loginPage(spec, undefined, { canReset: canMail }));
      if (method === 'GET' && path === '/') return redirect(s ? '/app' : '/login');

      // ---- ここから先はログインが必要
      if (!s && pend) return isApi ? apiError(401, 'mfa_required', '多要素認証のコードの入力が必要です') : redirect('/login/mfa');
      if (!s) return isApi ? apiError(401, 'unauthorized', 'ログインが必要です') : redirect('/login');
      // 管理者が設定した一時パスワードのままでは、パスワードの変更以外は使えない
      if (s.user.mustChange && path !== '/app/password' && path !== '/api/me' && path !== '/api/me/password') return isApi ? apiError(403, 'password_change_required', 'パスワードの変更が必要です') : redirect('/app/password');
      // 多要素認証が必須の役割は、登録するまで、登録に必要な画面とパスワード変更以外を使えない
      const mfaEnabled = mfa.isEnabled(s.user.id);
      const mfaRequired = (opts.mfa?.requiredRoles ?? []).includes(s.user.role);
      if (mfaRequired && !mfaEnabled && !(path === '/app/mfa' || path.startsWith('/app/mfa/') || path === '/api/mfa' || path.startsWith('/api/mfa/') || path === '/api/me' || path === '/app/password' || path === '/api/me/password')) return isApi ? apiError(403, 'mfa_enrollment_required', '多要素認証の登録が必要です') : redirect('/app/mfa');
      if (!NO_BODY.has(method) && !tokenOk(req.headers.get('x-csrf-token') ?? input._csrf)) return isApi ? apiError(403, 'csrf', 'CSRF トークンが正しくありません') : html(403, layout(spec, 'エラー', '<h1>画面の有効期限が切れました。読み込み直してください</h1>', { user: s.user, csrf: s.csrf }));
      const visible = spec.entities.filter((e) => can(spec, s.user.role, e.name, 'read'));
      const unread = Number((db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL').get(s.user.id) as Row).n);
      const isAdmin = s.user.role === 'admin'; // ユーザー管理ができるのは admin の役割だけ（仕様の検証で admin の存在を必須にしている）
      const ctx: Ctx = { user: s.user, csrf: s.csrf, nav: visible, unread, admin: isAdmin };
      const fail = (r: { status: number; message: string }, back: string) => html(r.status, errorPage(spec, ctx, r.message, back));
      const allow = (e: Entity, a: Action) => can(spec, s.user.role, e.name, a);
      const id = (v: string | undefined) => (v && /^\d{1,15}$/.test(v) ? Number(v) : NaN);

      // ---- JSON API
      if (isApi) {
        if (method === 'GET' && path === '/api/me') return json(200, { user: s.user, csrf: s.csrf, mfa: { enabled: mfaEnabled, required: mfaRequired } });
        if (method === 'GET' && path === '/api/meta') return json(200, { name: spec.name, entities: visible.map((e) => ({ ...e, can: (['read', 'create', 'update', 'delete'] as Action[]).filter((a) => allow(e, a)) })) });
        if (method === 'GET' && path === '/api/notifications') return json(200, { unread, items: db.prepare('SELECT id, message, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(s.user.id) });
        if (method === 'POST' && path === '/api/notifications/read') {
          const ids = Array.isArray(input.ids) ? input.ids.filter((x): x is number => Number.isSafeInteger(x)) : null;
          const r = ids ? (ids.length ? db.prepare(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`).run(now(), s.user.id, ...ids) : { changes: 0 }) : db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(now(), s.user.id);
          return json(200, { updated: Number(r.changes) });
        }
        if (seg[1] === 'mfa') {
          const others = () => db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(s.user.id, sha256(s.token)); // 設定の変更後は、ほかのログインを解除する
          if (seg.length === 2 && method === 'GET') return json(200, { ...mfa.status(s.user.id), required: mfaRequired });
          if (seg.length === 3 && method === 'POST') {
            if (seg[2] === 'enroll') {
              const pw = accounts.checkPassword(s.user.id, input.password);
              if (!pw.ok) return apiError(pw.status, pw.code, pw.message, pw.fields);
              const r = mfa.begin(s.user.id, s.user.username);
              return r.ok ? json(200, { ...r.value, qr_svg: qrSvg(r.value.uri) }) : apiError(r.status, r.code, r.message);
            }
            if (seg[2] === 'confirm') {
              const r = mfa.confirm(s.user.id, s.user.username, input.code);
              if (!r.ok) return apiError(r.status, r.code, r.message);
              others();
              return json(200, r.value);
            }
            if (seg[2] === 'disable' || seg[2] === 'recovery-codes') {
              if (seg[2] === 'disable' && mfaRequired) return apiError(409, 'required', 'この役割では多要素認証を無効にできません');
              if (!mfaEnabled) return apiError(409, 'not_enabled', '多要素認証は有効ではありません');
              const pw = accounts.checkPassword(s.user.id, input.password);
              if (!pw.ok) return apiError(pw.status, pw.code, pw.message, pw.fields);
              const v = mfa.verify(s.user.id, input.code);
              if (!v.ok) return apiError(v.status, v.code, v.message);
              if (seg[2] === 'recovery-codes') return json(200, { recovery_codes: mfa.regenerate(s.user.id, s.user.username) });
              mfa.disable(s.user.id, s.user.username);
              others();
              return json(200, { ok: true });
            }
          }
          return apiError(404, 'not_found', '存在しない API です');
        }
        if (method === 'POST' && path === '/api/me/password') {
          const r = accounts.changeOwn(s.user.id, input.current, input.password, sha256(s.token));
          return r.ok ? json(200, { ok: true }) : apiError(r.status, r.code, r.message, r.fields);
        }
        if (seg[1] === 'users') {
          if (!isAdmin) return apiError(403, 'forbidden', 'この操作は許可されていません');
          const uid = id(seg[2]);
          if (seg.length === 2 && method === 'GET') return json(200, { items: listUsers() });
          if (seg.length === 2 && method === 'POST') {
            const r = accounts.create({ username: input.username, password: input.password, role: input.role, email: input.email, mustChange: input.must_change === false ? false : true, invite: input.invite === true }, s.user.username);
            return r.ok ? json(201, r.value) : apiError(r.status, r.code, r.message, r.fields);
          }
          if (seg.length === 3 && !Number.isNaN(uid)) {
            if (method === 'GET') {
              const u = accounts.get(uid);
              return u ? json(200, { ...u, mfa: mfa.isEnabled(uid) }) : apiError(404, 'not_found', 'ユーザーが見つかりません');
            }
            if (method === 'PUT') {
              const r = accounts.update(uid, { role: input.role, email: input.email, active: input.active }, s.user);
              return r.ok ? json(200, r.value) : apiError(r.status, r.code, r.message, r.fields);
            }
          }
          if (seg.length === 4 && !Number.isNaN(uid) && method === 'POST') {
            if (seg[3] === 'mfa-reset') {
              if (uid === s.user.id) return apiError(409, 'self', '自分の多要素認証は、ここではリセットできません（「多要素認証」から、パスワードとコードを確認して無効にしてください）');
              if (!accounts.get(uid)) return apiError(404, 'not_found', 'ユーザーが見つかりません');
              mfa.reset(uid, s.user.username);
              db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid);
              return json(200, { ok: true });
            }
            const r = seg[3] === 'password' ? accounts.setPassword(uid, input.password, input.must_change !== false, s.user) : seg[3] === 'send-reset' ? accounts.sendReset(uid, s.user.username) : null;
            if (r) return r.ok ? json(200, { ok: true }) : apiError(r.status, r.code, r.message, r.fields);
          }
          return apiError(404, 'not_found', '存在しない API です');
        }
        const e = byName.get(seg[1] ?? '');
        if (!e) return apiError(404, 'not_found', '存在しないデータです');
        const need = (a: Action) => (allow(e, a) ? null : apiError(403, 'forbidden', 'この操作は許可されていません'));
        if (seg.length === 2 && method === 'GET') {
          const d = need('read');
          if (d) return d;
          const q = parseQuery(e, url.searchParams);
          const { total, rows } = search(e, q);
          return json(200, { items: rows.map((r) => outRow(e, r)), total, page: q.page, limit: q.limit });
        }
        if (seg.length === 3 && seg[2] === 'export.csv' && method === 'GET') {
          const d = need('read');
          if (d) return d;
          const { rows } = search(e, parseQuery(e, url.searchParams), false);
          const cols = ['id', ...e.fields.map((f) => f.name), 'revision', 'created_at', 'updated_at'];
          audit(s.user.username, 'export', e.name, null, { rows: rows.length });
          return new Response(`﻿${[cols.join(','), ...rows.map((r) => { const o = outRow(e, r); return cols.map((c) => csvCell(o[c])).join(','); })].join('\r\n')}\r\n`, { headers: { ...security, 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${e.name}.csv"` } });
        }
        if (seg.length === 2 && method === 'POST') {
          const d = need('create');
          if (d) return d;
          const r = create(e, s, input);
          return r.ok ? json(201, outRow(e, r.row)) : apiError(r.status, r.code, r.message, r.fields);
        }
        const rid = id(seg[2]);
        if (!Number.isNaN(rid) && seg.length >= 4) {
          const out = (r: Result) => (r.ok ? json(200, { ok: true }) : apiError(r.status, r.code, r.message, r.fields));
          if (seg[3] === 'files' && attachmentsOf(e)) {
            if (seg.length === 4 && method === 'GET') {
              const d = need('read');
              if (d) return d;
              return getRow(e, rid) ? json(200, { items: filesOf(e, rid) }) : apiError(404, 'not_found', '見つかりません');
            }
            if (seg.length === 4 && method === 'POST') {
              const d = need('update');
              if (d) return d;
              const r = attach(e, s, rid, body.file);
              return r.ok ? json(201, r.file) : apiError(r.status, r.code, r.message);
            }
            if (seg.length === 5 && method === 'GET') {
              const d = need('read');
              if (d) return d;
              return download(e, rid, id(seg[4]), s.user.username) ?? apiError(404, 'not_found', 'ファイルが見つかりません');
            }
            if (seg.length === 5 && method === 'DELETE') {
              const d = need('update');
              if (d) return d;
              return out(detach(e, s, rid, id(seg[4])));
            }
          }
          if (e.workflow && seg[3] === 'history' && seg.length === 4 && method === 'GET') {
            const d = need('read');
            if (d) return d;
            return getRow(e, rid) ? json(200, { items: historyOf(e, rid), pending: pendingOf(e, rid) }) : apiError(404, 'not_found', '見つかりません');
          }
          if (e.workflow && seg[3] === 'transitions' && seg.length === 5 && method === 'POST') {
            const d = need('read');
            if (d) return d;
            const r = transition(e, s, rid, seg[4]!, input.revision, input.comment);
            if (!r.ok) return apiError(r.status, r.code, r.message, r.fields);
            return json(200, { ...outRow(e, r.row), ...('pending' in r ? { pending: r.pending } : {}) });
          }
        }
        if (seg.length === 3 && !Number.isNaN(rid)) {
          if (method === 'GET') {
            const d = need('read');
            if (d) return d;
            const row = getRow(e, rid);
            return row ? json(200, outRow(e, row)) : apiError(404, 'not_found', '見つかりません');
          }
          if (method === 'PUT') {
            const d = need('update');
            if (d) return d;
            const { revision, ...rest } = input;
            const r = update(e, s, rid, revision, rest);
            return r.ok ? json(200, outRow(e, r.row)) : apiError(r.status, r.code, r.message, r.fields);
          }
          if (method === 'DELETE') {
            const d = need('delete');
            if (d) return d;
            const r = remove(e, s, rid, url.searchParams.get('revision') ?? undefined);
            return r.ok ? json(200, { ok: true }) : apiError(r.status, r.code, r.message);
          }
        }
        return apiError(404, 'not_found', '存在しない API です');
      }

      // ---- 管理画面
      if (seg[0] !== 'app') return html(404, layout(spec, '見つかりません', '<h1>ページが見つかりません</h1>', ctx));
      if (seg.length === 1 && method === 'GET') return html(200, dashboard(spec, ctx, Object.fromEntries(visible.map((e) => [e.name, Number((db.prepare(`SELECT COUNT(*) AS n FROM t_${e.name}`).get() as Row).n)]))));
      if (seg[1] === 'password' && seg.length === 2) {
        if (method === 'GET') return html(200, passwordPage(spec, ctx, { forced: s.user.mustChange, done: url.searchParams.get('done') === '1' }));
        if (method === 'POST') {
          const r = accounts.changeOwn(s.user.id, input.current, input.password, sha256(s.token));
          if (!r.ok) return html(r.status, passwordPage(spec, ctx, { forced: s.user.mustChange, errors: r.fields ?? { current: r.message } }));
          return redirect(s.user.mustChange ? '/app' : '/app/password?done=1');
        }
      }
      if (seg[1] === 'mfa') {
        const stat = mfa.status(s.user.id);
        const page = (o: { errors?: Record<string, string>; notice?: string } = {}, status = 200) => html(status, mfaPage(spec, ctx, { ...stat, required: mfaRequired, forced: mfaRequired && !stat.enabled, errors: o.errors, notice: o.notice }), {});
        const others = () => db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(s.user.id, sha256(s.token));
        const enrollView = (error?: string, status = 200) => {
          const p = mfa.pending(s.user.id, s.user.username);
          return p ? html(status, mfaEnrollPage(spec, ctx, { secret: p.secret, uri: p.uri, svg: qrSvg(p.uri), error })) : redirect('/app/mfa');
        };
        if (seg.length === 2 && method === 'GET') return page({ notice: url.searchParams.get('recovery') === '1' ? 'リカバリーコードでログインしました。残りが少ない場合は、新しいコードを作り直してください。' : undefined });
        if (seg.length === 3 && seg[2] === 'enroll' && method === 'GET') return enrollView();
        if (seg.length === 3 && method === 'POST') {
          if (seg[2] === 'enroll') {
            const pw = accounts.checkPassword(s.user.id, input.password);
            if (!pw.ok) return page({ errors: { password: pw.fields?.password ?? pw.message } }, pw.status);
            const r = mfa.begin(s.user.id, s.user.username);
            return r.ok ? enrollView() : fail(r, '/app/mfa');
          }
          if (seg[2] === 'confirm') {
            const r = mfa.confirm(s.user.id, s.user.username, input.code);
            if (!r.ok) return r.code === 'not_pending' ? redirect('/app/mfa') : enrollView(r.message, r.status);
            others();
            return html(200, recoveryPage(spec, ctx, r.value.recovery_codes));
          }
          if (seg[2] === 'disable' || seg[2] === 'recovery-codes') {
            if (seg[2] === 'disable' && mfaRequired) return fail({ status: 409, message: 'この役割では多要素認証を無効にできません' }, '/app/mfa');
            if (!stat.enabled) return redirect('/app/mfa');
            const pw = accounts.checkPassword(s.user.id, input.password);
            if (!pw.ok) return page({ errors: { [seg[2] === 'disable' ? 'd_password' : 'r_password']: pw.fields?.password ?? pw.message } }, pw.status);
            const v = mfa.verify(s.user.id, input.code);
            if (!v.ok) return page({ errors: { [seg[2] === 'disable' ? 'd_code' : 'r_code']: v.message } }, v.status);
            if (seg[2] === 'recovery-codes') return html(200, recoveryPage(spec, ctx, mfa.regenerate(s.user.id, s.user.username)));
            mfa.disable(s.user.id, s.user.username);
            others();
            return redirect('/app/mfa');
          }
        }
        return html(404, layout(spec, '見つかりません', '<h1>ページが見つかりません</h1>', ctx));
      }
      if (seg[1] === 'users') {
        if (!isAdmin) return html(403, layout(spec, '権限がありません', '<h1>この操作は許可されていません</h1>', ctx));
        const uform = (u: UserRow | undefined, values: Row, errors: Record<string, string>, extra: { message?: string; done?: string } = {}, status = 200) =>
          html(status, userFormPage(spec, ctx, { user: u, values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v ?? '')])), errors, canMail, self: u?.id === s.user.id, mfa: u ? mfa.isEnabled(u.id) : false, ...extra }));
        const uid = id(seg[2]);
        if (seg.length === 2 && method === 'GET') return html(200, usersPage(spec, ctx, listUsers()));
        if (seg.length === 3 && seg[2] === 'new' && method === 'GET') return uform(undefined, {}, {});
        if (seg.length === 2 && method === 'POST') {
          const r = accounts.create({ username: input.username, password: input.password, role: input.role, email: input.email, invite: input.invite === 'true' }, s.user.username);
          if (r.ok) return redirect(`/app/users/${r.value.id}`);
          return uform(undefined, { username: input.username, role: input.role, email: input.email }, r.fields ?? {}, { message: r.fields ? undefined : r.message }, r.status);
        }
        const target = Number.isNaN(uid) ? null : accounts.get(uid);
        if (!target) return html(404, layout(spec, '見つかりません', '<h1>ユーザーが見つかりません</h1>', ctx));
        if (seg.length === 3 && method === 'GET') return uform(target, {}, {}, { done: url.searchParams.get('done') === '1' ? '保存しました' : url.searchParams.get('done') === 'mail' ? '再設定のメールを送信待ちにしました' : url.searchParams.get('done') === 'pw' ? '一時パスワードを設定しました' : url.searchParams.get('done') === 'mfa' ? '多要素認証をリセットしました（本人はログインし直します）' : undefined });
        if (seg.length === 3 && method === 'POST') {
          const self = target.id === s.user.id;
          const r = accounts.update(uid, { ...(self ? {} : { role: input.role, active: input.active === 'true' }), email: input.email }, s.user);
          if (r.ok) return redirect(`/app/users/${uid}?done=1`);
          return uform(target, { role: input.role, email: input.email, active: input.active }, r.fields ?? {}, { message: r.fields ? undefined : r.message }, r.status);
        }
        if (seg.length === 4 && seg[3] === 'password' && method === 'POST') {
          const r = accounts.setPassword(uid, input.password, input.must_change === 'true', s.user);
          return r.ok ? redirect(`/app/users/${uid}?done=pw`) : uform(target, {}, r.fields?.password ? { tpassword: r.fields.password } : {}, { message: r.fields ? undefined : r.message }, r.status);
        }
        if (seg.length === 4 && seg[3] === 'mfa-reset' && method === 'POST') {
          if (uid === s.user.id) return uform(target, {}, {}, { message: '自分の多要素認証は、ここではリセットできません（「多要素認証」から、パスワードとコードを確認して無効にしてください）' }, 409);
          mfa.reset(uid, s.user.username);
          db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid);
          return redirect(`/app/users/${uid}?done=mfa`);
        }
        if (seg.length === 4 && seg[3] === 'send-reset' && method === 'POST') {
          const r = accounts.sendReset(uid, s.user.username);
          return r.ok ? redirect(`/app/users/${uid}?done=mail`) : uform(target, {}, {}, { message: r.message }, r.status);
        }
        return html(404, layout(spec, '見つかりません', '<h1>ページが見つかりません</h1>', ctx));
      }
      if (seg[1] === 'notifications' && seg.length === 2 && method === 'GET') return html(200, notificationsPage(spec, ctx, db.prepare('SELECT id, message, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(s.user.id) as unknown as NotificationRow[]));
      if (seg[1] === 'notifications' && seg[2] === 'read' && seg.length === 3 && method === 'POST') {
        db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(now(), s.user.id);
        return redirect('/app/notifications');
      }
      const e = byName.get(seg[1] ?? '');
      if (!e) return html(404, layout(spec, '見つかりません', '<h1>ページが見つかりません</h1>', ctx));
      const denied = () => html(403, layout(spec, '権限がありません', '<h1>この操作は許可されていません</h1>', ctx));
      const form = (values: Row, errors: Record<string, string>, extra: { id?: number; revision?: number; message?: string } = {}, status = 200) => {
        const row = extra.id !== undefined ? getRow(e, extra.id) : undefined;
        const locked = row ? isLocked(e, row) : false;
        const wf = e.workflow;
        const at = attachmentsOf(e);
        const state = row ? stateOf(e, row)! : wf?.initial ?? '';
        return html(
          status,
          formPage(spec, e, ctx, {
            values,
            errors,
            refOptions: refOptions(e),
            canUpdate: allow(e, 'update') && !locked,
            canDelete: allow(e, 'delete') && !locked,
            locked,
            ...extra,
            attachments: at && row ? { list: filesOf(e, Number(row.id)) as never, canChange: allow(e, 'update') && !locked, maxBytes: at.maxBytes, extensions: at.extensions } : undefined,
            workflow: wf
              ? {
                  field: wf.field,
                  state,
                  locked,
                  transitions: row ? availableTransitions(wf, state, s.user.role).filter((t) => !(t.notSelf && row.created_by === s.user.username)).map((t) => ({ name: t.name, label: t.label ?? t.name, comment: t.comment ?? 'optional', approvals: t.approvals ?? 1 })) : [],
                  history: row ? (historyOf(e, Number(row.id)).map((h) => ({ ...h, transition: String(h.transition).replace(/^[a-z][a-z0-9_]*/, (n) => wf.transitions.find((t) => t.name === n)?.label ?? n) })) as never) : [],
                  pending: row ? pendingOf(e, Number(row.id)) : [],
                }
              : undefined,
          }),
        );
      };
      if (seg.length === 2 && method === 'GET') {
        if (!allow(e, 'read')) return denied();
        const q = parseQuery(e, url.searchParams);
        const { total, rows } = search(e, q);
        return html(200, listPage(spec, e, ctx, { rows, total, page: q.page, limit: q.limit, q: q.q, sort: q.sort, order: q.order, refs: refLabels(e, rows), canCreate: allow(e, 'create'), canUpdate: allow(e, 'update'), canExport: true }));
      }
      if (seg.length === 3 && seg[2] === 'new' && method === 'GET') return allow(e, 'create') ? form(Object.fromEntries(e.fields.filter((f) => f.default !== undefined).map((f) => [f.name, f.default])), {}) : denied();
      if (seg.length === 2 && method === 'POST') {
        if (!allow(e, 'create')) return denied();
        const values = formInput(e, body.form ?? new URLSearchParams());
        const r = create(e, s, values);
        return r.ok ? redirect(`/app/${e.name}`) : form(values, r.fields ?? {}, { message: r.fields ? undefined : r.message }, r.status);
      }
      const rid = id(seg[2]);
      if (!Number.isNaN(rid) && seg.length >= 3) {
        if (seg.length === 3 && method === 'GET') {
          if (!allow(e, 'read')) return denied();
          const row = getRow(e, rid);
          return row ? form(outRow(e, row), {}, { id: rid, revision: Number(row.revision) }) : html(404, layout(spec, '見つかりません', '<h1>見つかりません</h1>', ctx));
        }
        if (seg.length === 3 && method === 'POST') {
          if (!allow(e, 'update')) return denied();
          const values = formInput(e, body.form ?? new URLSearchParams());
          const r = update(e, s, rid, input.revision, values);
          if (r.ok) return redirect(`/app/${e.name}`);
          const cur = getRow(e, rid);
          return form({ ...values }, r.fields ?? {}, { id: rid, revision: cur ? Number(cur.revision) : undefined, message: r.fields ? undefined : r.message }, r.status);
        }
        if (seg[3] === 'files' && attachmentsOf(e)) {
          const back = `/app/${e.name}/${rid}`;
          if (seg.length === 4 && method === 'POST') {
            if (!allow(e, 'update')) return denied();
            const r = attach(e, s, rid, body.file);
            return r.ok ? redirect(back) : fail(r, back);
          }
          if (seg.length === 5 && method === 'GET') return allow(e, 'read') ? (download(e, rid, id(seg[4]), s.user.username) ?? fail({ status: 404, message: 'ファイルが見つかりません' }, back)) : denied();
          if (seg.length === 6 && seg[5] === 'delete' && method === 'POST') {
            if (!allow(e, 'update')) return denied();
            const r = detach(e, s, rid, id(seg[4]));
            return r.ok ? redirect(back) : fail(r, back);
          }
        }
        if (e.workflow && seg[3] === 'transitions' && seg.length === 5 && method === 'POST') {
          if (!allow(e, 'read')) return denied();
          const r = transition(e, s, rid, seg[4]!, input.revision, input.comment);
          return r.ok ? redirect(`/app/${e.name}/${rid}`) : fail(r, `/app/${e.name}/${rid}`);
        }
        if (seg.length === 4 && seg[3] === 'delete' && method === 'POST') {
          if (!allow(e, 'delete')) return denied();
          const r = remove(e, s, rid, input.revision);
          return r.ok ? redirect(`/app/${e.name}`) : fail(r, `/app/${e.name}/${rid}`);
        }
      }
      return html(404, layout(spec, '見つかりません', '<h1>ページが見つかりません</h1>', ctx));
    } catch (err) {
      // 内部のエラーは利用者へ見せない（詳細はログへ）
      console.error(err);
      return json(500, { error: { code: 'internal', message: 'サーバーでエラーが発生しました' } });
    }
  };
  return {
    handle,
    addUser,
    flushOutbox,
    maxBodyBytes,
    authenticate: (req) => {
      const s = sessionOf(req);
      return s ? { id: s.user.id, username: s.user.username, role: s.user.role, mustChangePassword: s.user.mustChange, mfaEnabled: mfa.isEnabled(s.user.id), csrf: s.csrf } : null;
    },
    resetMfa: (username) => {
      const u = db.prepare('SELECT id FROM users WHERE username = ?').get(username) as Row | undefined;
      if (!u) return false;
      const had = mfa.reset(Number(u.id), 'operator');
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(Number(u.id));
      return had;
    },
    can: (role, entity, action) => can(spec, role, entity, action),
    spec,
  };
}
