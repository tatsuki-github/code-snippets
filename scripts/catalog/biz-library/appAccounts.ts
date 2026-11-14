/**
 * ユーザー管理とパスワード再設定（appRuntime が使う）。
 * - パスワード: scrypt。長さ・推測されやすい値・ユーザー名と同じ値を検査する。
 * - 再設定リンク: ランダムな 256 ビットのトークン。DB には sha256 だけを保存し、期限つき・1 回限り。使うとそのユーザーの全セッションが切れる。
 * - ユーザーは削除せず無効化する（監査ログの操作者を残すため）。最後の管理者・自分自身を締め出す操作は拒否する。
 * - 再設定の依頼は、登録の有無にかかわらず同じ応答にする（ユーザーの存在を知られないため）。依頼は回数を制限する。
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(password, salt, 32).toString('hex')}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  const [kind, salt, hash] = stored.split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const a = scryptSync(password, salt, 32);
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export const USERNAME_RE = /^[A-Za-z0-9._@-]{3,64}$/;
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;
/** メールアドレスを検査して小文字にそろえる。空は null。 */
export function normalizeEmail(raw: unknown): { ok: true; value: string | null } | { ok: false } {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false };
  const v = raw.trim().toLowerCase();
  return v.length <= 254 && EMAIL_RE.test(v) ? { ok: true, value: v } : { ok: false };
}

const COMMON = new Set(['password12', 'password123', 'password1234', 'password12345', 'passw0rd123', 'qwertyuiop', 'qwerty12345', '1234567890', '12345678901', '123456789012', '0123456789', 'abcdefghij', 'abcd123456', 'administrator', 'admin12345', 'admin123456', 'welcome123', 'welcome1234', 'letmein123', 'iloveyou123', 'changeme123', 'changeme1234', 'zaq12wsxcde', '1q2w3e4r5t', 'p@ssw0rd123', 'p@ssword123', 'aaaaaaaaaa', 'a1b2c3d4e5']);
/** パスワードの規則を検査する。問題があれば理由、なければ null。 */
export function validatePassword(password: unknown, username: string): string | null {
  if (typeof password !== 'string') return 'パスワードを入力してください';
  const n = [...password].length;
  if (n < 10) return 'パスワードは 10 文字以上にしてください';
  if (n > 200) return 'パスワードは 200 文字以内にしてください';
  if (/[\u0000-\u001f\u007f]/.test(password)) return '使えない文字が含まれています';
  const lower = password.toLowerCase();
  if (lower === username.toLowerCase()) return 'ユーザー名と同じパスワードは使えません';
  if (COMMON.has(lower)) return '推測されやすいパスワードです。別のものにしてください';
  if (new Set(password).size < 4) return '同じ文字の繰り返しは使えません';
  return null;
}

export type MailKind = 'password_reset' | 'invite';
export type AccountDeps = {
  db: DatabaseSync;
  roles: readonly string[];
  now: () => string;
  /** 監査ログへ（パスワードとトークンは渡さない）。 */
  audit: (actor: string | null, action: string, targetId: number | null, detail?: unknown) => void;
  /** 再設定・招待のメールを送信待ちへ（false なら再設定の機能は使えない）。 */
  mail?: (to: { username: string; email: string; role: string }, kind: MailKind, linkPath: string) => void;
  resetMinutes?: number;
  inviteHours?: number;
};
export type User = { id: number; username: string; role: string; email: string | null; active: boolean; must_change: boolean; created_at: string };
export type Res<T = undefined> = { ok: true; value: T } | { ok: false; status: number; code: string; message: string; fields?: Record<string, string> };
const bad = (status: number, code: string, message: string, fields?: Record<string, string>): Res<never> => ({ ok: false, status, code, message, ...(fields ? { fields } : {}) });
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
type Row = Record<string, unknown>;

/** users の追加の列・再設定トークンの表・メールの索引を用意する（足りないものだけ追加）。 */
export function ensureAccountSchema(db: DatabaseSync): void {
  const have = new Set((db.prepare('PRAGMA table_info(users)').all() as Row[]).map((r) => String(r.name)));
  if (!have.has('email')) db.exec('ALTER TABLE users ADD COLUMN email TEXT');
  if (!have.has('must_change')) db.exec('ALTER TABLE users ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0');
  if (!have.has('password_changed_at')) db.exec('ALTER TABLE users ADD COLUMN password_changed_at TEXT');
  db.exec('CREATE TABLE IF NOT EXISTS password_resets (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL)');
  try {
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS u_users_email ON users(lower(email)) WHERE email IS NOT NULL');
  } catch {
    // すでに同じメールのユーザーがいる古い DB では作れない。登録・更新時の検査（アプリ側）で重複を防ぐ
  }
  const outbox = new Set((db.prepare('PRAGMA table_info(outbox)').all() as Row[]).map((r) => String(r.name)));
  if (outbox.size) {
    if (!outbox.has('kind')) db.exec("ALTER TABLE outbox ADD COLUMN kind TEXT NOT NULL DEFAULT 'notification'");
    if (!outbox.has('sensitive')) db.exec('ALTER TABLE outbox ADD COLUMN sensitive INTEGER NOT NULL DEFAULT 0');
  }
}

export function createAccounts(d: AccountDeps) {
  const { db } = d;
  const resetTtl = (d.resetMinutes ?? 30) * 60_000;
  const inviteTtl = (d.inviteHours ?? 72) * 3_600_000;
  const view = (r: Row): User => ({ id: Number(r.id), username: String(r.username), role: String(r.role), email: (r.email as string | null) ?? null, active: r.active === 1, must_change: r.must_change === 1, created_at: String(r.created_at) });
  const byId = (id: number) => db.prepare('SELECT id, username, role, email, active, must_change, created_at FROM users WHERE id = ?').get(id) as Row | undefined;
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
  const emailTaken = (email: string, exceptId = 0) => !!db.prepare('SELECT 1 FROM users WHERE lower(email) = ? AND id <> ?').get(email, exceptId);
  const activeAdmins = (exceptId: number) => Number((db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id <> ?").get(exceptId) as Row).n);
  const dropSessions = (userId: number, keepHash?: string) => db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(userId, keepHash ?? '');
  const issue = (userId: number, ttl: number) => {
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(userId); // 有効なリンクは常に最新の 1 つ
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)').run(userId, sha256(token), Date.now() + ttl, d.now());
    return token;
  };
  const sendLink = (u: Row, kind: MailKind, ttl: number) => {
    const token = issue(Number(u.id), ttl);
    d.mail!({ username: String(u.username), email: String(u.email), role: String(u.role) }, kind, `/reset?token=${token}`);
  };
  /** 再設定・招待のメールを送れる構成か。 */
  const canMail = !!d.mail;

  // 再設定の依頼の回数制限（メモリ上。再起動で消える）
  const asked = new Map<string, { n: number; since: number }>();
  const limited = (key: string, max: number) => {
    const t = Date.now();
    const e = asked.get(key);
    if (!e || t - e.since > 15 * 60_000) {
      asked.set(key, { n: 1, since: t });
      return false;
    }
    e.n++;
    return e.n > max;
  };
  const pwFailures = new Map<string, { n: number; until: number }>();

  return {
    canMail,
    list: (): User[] => (db.prepare('SELECT id, username, role, email, active, must_change, created_at FROM users ORDER BY id').all() as Row[]).map(view),
    get: (id: number): User | null => {
      const r = byId(id);
      return r ? view(r) : null;
    },

    create(input: { username: unknown; password?: unknown; role: unknown; email?: unknown; mustChange?: boolean; invite?: boolean }, actor: string | null): Res<User> {
      const fields: Record<string, string> = {};
      const username = typeof input.username === 'string' ? input.username : '';
      if (!USERNAME_RE.test(username)) fields.username = '英数字と . _ @ - の 3〜64 文字にしてください';
      if (typeof input.role !== 'string' || !d.roles.includes(input.role)) fields.role = '役割を選んでください';
      const email = normalizeEmail(input.email);
      if (!email.ok) fields.email = 'メールアドレスの形式が正しくありません';
      else if (email.value && emailTaken(email.value)) fields.email = 'このメールアドレスはすでに使われています';
      let password: string;
      if (input.invite) {
        if (!canMail) return bad(409, 'no_mailer', '招待メールを送れる設定（deliver と baseUrl）がありません');
        if (email.ok && !email.value) fields.email = '招待にはメールアドレスが必要です';
        password = randomBytes(32).toString('hex'); // 本人が設定するまで誰も知らない値
      } else {
        const msg = validatePassword(input.password, username);
        if (msg) fields.password = msg;
        password = String(input.password ?? '');
      }
      if (Object.keys(fields).length) return bad(422, 'invalid', '入力に誤りがあります', fields);
      try {
        return tx(() => {
          const r = db.prepare('INSERT INTO users (username, password_hash, role, active, created_at, email, must_change, password_changed_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?)').run(username, hashPassword(password), String(input.role), d.now(), email.ok ? email.value : null, input.invite ? 1 : (input.mustChange ?? true) ? 1 : 0, d.now());
          const row = byId(Number(r.lastInsertRowid))!;
          if (input.invite) sendLink(row, 'invite', inviteTtl);
          d.audit(actor, 'user_create', Number(row.id), { username, role: input.role, invite: !!input.invite });
          return { ok: true as const, value: view(row) };
        });
      } catch (err) {
        if (/UNIQUE/i.test(String((err as Error).message))) return bad(409, 'conflict', 'このユーザー名（またはメールアドレス）はすでに使われています', { username: 'すでに使われています' });
        throw err;
      }
    },

    update(id: number, patch: { role?: unknown; email?: unknown; active?: unknown }, actor: { id: number; username: string }): Res<User> {
      const cur = byId(id);
      if (!cur) return bad(404, 'not_found', 'ユーザーが見つかりません');
      const fields: Record<string, string> = {};
      const set: Record<string, string | number | null> = {};
      if (patch.role !== undefined) {
        if (typeof patch.role !== 'string' || !d.roles.includes(patch.role)) fields.role = '役割を選んでください';
        else if (patch.role !== cur.role) set.role = patch.role;
      }
      if (patch.email !== undefined) {
        const e = normalizeEmail(patch.email);
        if (!e.ok) fields.email = 'メールアドレスの形式が正しくありません';
        else if (e.value && emailTaken(e.value, id)) fields.email = 'このメールアドレスはすでに使われています';
        else if (e.value !== ((cur.email as string | null) ?? null)) set.email = e.value;
      }
      if (patch.active !== undefined) {
        if (typeof patch.active !== 'boolean') fields.active = '真偽値で指定してください';
        else if (patch.active !== (cur.active === 1)) set.active = patch.active ? 1 : 0;
      }
      if (Object.keys(fields).length) return bad(422, 'invalid', '入力に誤りがあります', fields);
      if (!Object.keys(set).length) return { ok: true, value: view(cur) };
      if (actor.id === id && ('role' in set || set.active === 0)) return bad(409, 'self', '自分自身の役割の変更・無効化はできません（締め出し防止）');
      return tx(() => {
        // 最後の管理者を失わない（同時に行われても、トランザクションの中で数える）
        if (cur.role === 'admin' && cur.active === 1 && ('role' in set || set.active === 0) && activeAdmins(id) === 0) return bad(409, 'last_admin', '最後の管理者は、役割の変更も無効化もできません');
        db.prepare(`UPDATE users SET ${Object.keys(set).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(set), id);
        if (set.active === 0 || 'role' in set) dropSessions(id); // 無効化・役割の変更は、ログインし直してから有効にする
        if (set.active === 0) db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(id);
        d.audit(actor.username, 'user_update', id, set);
        return { ok: true as const, value: view(byId(id)!) };
      });
    },

    /** 管理者が一時パスワードを設定する。本人は次回のログインで変更を求められる（既定）。 */
    setPassword(id: number, password: unknown, mustChange: boolean, actor: { id: number; username: string }): Res {
      const u = byId(id);
      if (!u) return bad(404, 'not_found', 'ユーザーが見つかりません');
      if (actor.id === id) return bad(409, 'self', '自分のパスワードは「パスワード変更」から変更してください');
      const msg = validatePassword(password, String(u.username));
      if (msg) return bad(422, 'invalid', '入力に誤りがあります', { password: msg });
      return tx(() => {
        db.prepare('UPDATE users SET password_hash = ?, must_change = ?, password_changed_at = ? WHERE id = ?').run(hashPassword(String(password)), mustChange ? 1 : 0, d.now(), id);
        dropSessions(id);
        db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(id);
        d.audit(actor.username, 'password_set', id, { must_change: mustChange });
        return { ok: true as const, value: undefined };
      });
    },

    /** 管理者が再設定のメールを送る。 */
    sendReset(id: number, actor: string): Res {
      const u = byId(id);
      if (!u) return bad(404, 'not_found', 'ユーザーが見つかりません');
      if (!canMail) return bad(409, 'no_mailer', '再設定メールを送れる設定（deliver と baseUrl）がありません');
      if (!u.email) return bad(409, 'no_email', 'このユーザーにはメールアドレスがありません');
      if (u.active !== 1) return bad(409, 'inactive', '無効なユーザーには送れません');
      return tx(() => {
        sendLink(u, 'password_reset', resetTtl);
        d.audit(actor, 'password_reset_sent', id);
        return { ok: true as const, value: undefined };
      });
    },

    /** 重要な操作の前に、本人のパスワードを確かめ直す（多要素認証の登録・無効化など）。失敗が続くとロックする。 */
    checkPassword(userId: number, password: unknown): Res {
      const u = db.prepare('SELECT username, password_hash FROM users WHERE id = ?').get(userId) as Row | undefined;
      if (!u) return bad(404, 'not_found', 'ユーザーが見つかりません');
      const key = String(u.username).toLowerCase();
      const f = pwFailures.get(key);
      if (f && f.until > Date.now()) return bad(429, 'locked', '失敗が続いたため、しばらくしてからやり直してください');
      if (typeof password !== 'string' || !verifyPassword(password, String(u.password_hash))) {
        const n = (f?.n ?? 0) + 1;
        pwFailures.set(key, { n, until: n >= 5 ? Date.now() + 15 * 60_000 : 0 });
        return bad(422, 'invalid', '入力に誤りがあります', { password: 'パスワードが違います' });
      }
      pwFailures.delete(key);
      return { ok: true, value: undefined };
    },

    /** ログイン中の本人がパスワードを変える。ほかのセッションは切れる（いまのセッションは残る）。 */
    changeOwn(userId: number, current: unknown, next: unknown, keepTokenHash: string): Res {
      const u = db.prepare('SELECT id, username, password_hash FROM users WHERE id = ?').get(userId) as Row | undefined;
      if (!u) return bad(404, 'not_found', 'ユーザーが見つかりません');
      const key = String(u.username).toLowerCase();
      const f = pwFailures.get(key);
      if (f && f.until > Date.now()) return bad(429, 'locked', '失敗が続いたため、しばらくしてからやり直してください');
      if (typeof current !== 'string' || !verifyPassword(current, String(u.password_hash))) {
        const n = (f?.n ?? 0) + 1;
        pwFailures.set(key, { n, until: n >= 5 ? Date.now() + 15 * 60_000 : 0 });
        return bad(422, 'invalid', '入力に誤りがあります', { current: '現在のパスワードが違います' });
      }
      pwFailures.delete(key);
      const msg = validatePassword(next, String(u.username));
      if (msg) return bad(422, 'invalid', '入力に誤りがあります', { password: msg });
      if (next === current) return bad(422, 'invalid', '入力に誤りがあります', { password: '現在と同じパスワードは使えません' });
      return tx(() => {
        db.prepare('UPDATE users SET password_hash = ?, must_change = 0, password_changed_at = ? WHERE id = ?').run(hashPassword(String(next)), d.now(), userId);
        dropSessions(userId, keepTokenHash);
        db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(userId);
        d.audit(String(u.username), 'password_change', userId);
        return { ok: true as const, value: undefined };
      });
    },

    /** 「パスワードを忘れた」の依頼。登録の有無・メールの有無にかかわらず呼び出し側は同じ応答を返すこと。 */
    requestReset(identifierRaw: unknown): void {
      if (!canMail || typeof identifierRaw !== 'string') return;
      const identifier = identifierRaw.trim().slice(0, 254);
      if (!identifier || limited(`id:${identifier.toLowerCase()}`, 3) || limited('all', 60)) return;
      let u = db.prepare('SELECT id, username, role, email, active FROM users WHERE username = ?').get(identifier) as Row | undefined;
      if (!u && EMAIL_RE.test(identifier)) {
        const rows = db.prepare('SELECT id, username, role, email, active FROM users WHERE lower(email) = ?').all(identifier.toLowerCase()) as Row[];
        if (rows.length === 1) u = rows[0];
      }
      const ok = !!u && u.active === 1 && !!u.email;
      d.audit(null, 'password_reset_requested', ok ? Number(u!.id) : null, { found: ok });
      if (ok) tx(() => sendLink(u!, 'password_reset', resetTtl));
    },

    /** 画面を出す前に、リンクが有効かを調べる（使わない）。 */
    checkToken(token: unknown): boolean {
      if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return false;
      const r = db.prepare('SELECT p.expires_at, u.active FROM password_resets p JOIN users u ON u.id = p.user_id WHERE p.token_hash = ?').get(sha256(token)) as Row | undefined;
      return !!r && Number(r.expires_at) > Date.now() && r.active === 1;
    },

    /** リンクのトークンで新しいパスワードを設定する。使い切り。全セッションが切れる。 */
    confirmReset(token: unknown, password: unknown): Res<{ username: string }> {
      const invalid = bad(400, 'invalid_token', 'リンクが無効か、期限が切れています。もう一度、再設定をお申し込みください');
      if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return invalid;
      return tx((): Res<{ username: string }> => {
        const r = db.prepare('SELECT p.id, p.user_id, p.expires_at, u.username, u.active FROM password_resets p JOIN users u ON u.id = p.user_id WHERE p.token_hash = ?').get(sha256(token)) as Row | undefined;
        if (!r || Number(r.expires_at) <= Date.now() || r.active !== 1) return invalid;
        const msg = validatePassword(password, String(r.username));
        if (msg) return bad(422, 'invalid', '入力に誤りがあります', { password: msg }); // 規則に合わない入力ではリンクを使い切らない
        db.prepare('UPDATE users SET password_hash = ?, must_change = 0, password_changed_at = ? WHERE id = ?').run(hashPassword(String(password)), d.now(), Number(r.user_id));
        db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(Number(r.user_id));
        dropSessions(Number(r.user_id));
        pwFailures.delete(String(r.username).toLowerCase());
        d.audit(String(r.username), 'password_reset', Number(r.user_id));
        return { ok: true, value: { username: String(r.username) } };
      });
    },

    /** 期限切れのトークンを消す。 */
    purge(): void {
      db.prepare('DELETE FROM password_resets WHERE expires_at < ?').run(Date.now());
    },
  };
}
