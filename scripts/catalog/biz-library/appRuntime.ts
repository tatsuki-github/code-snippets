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
 * 複数台構成・ファイルの添付・通知・外部サービス連携・帳票は含まない（別の部品と組み合わせる）。
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { can, normalizeSpec, validateRecord, type Action, type AppSpec, type Entity, type NormalizedSpec, type Value } from './appSpec';
import { CSS, dashboard, formPage, layout, listPage, loginPage, type Ctx, type RefLabels } from './appUi';

export { SpecError, normalizeSpec, validateRecord, type AppSpec } from './appSpec';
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
};
export type AppInstance = {
  handle: (req: Request) => Promise<Response>;
  addUser: (username: string, password: string, role: string) => void;
  /** リクエストのログイン中のユーザー（未ログインは null）。仕様で表せない独自の処理を handle の外側に足すときに使う。 */
  authenticate: (req: Request) => { id: number; username: string; role: string; csrf: string } | null;
  /** データごとの操作の可否（独自の処理でも同じ権限で判定する）。 */
  can: (role: string, entity: string, action: Action) => boolean;
  spec: NormalizedSpec;
};

type Row = Record<string, unknown>;
const NO_BODY = new Set(['GET', 'HEAD', 'OPTIONS']);
const MAX_BODY = 1_000_000;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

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
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, username TEXT, action TEXT NOT NULL, entity TEXT, record_id INTEGER, detail TEXT);`);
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

  const addUser = (username: string, password: string, role: string) => {
    if (!/^[A-Za-z0-9._@-]{3,64}$/.test(username)) throw new Error('ユーザー名は英数字と . _ @ - の 3〜64 文字にしてください');
    if (password.length < 10) throw new Error('パスワードは 10 文字以上にしてください');
    if (!spec.roles.some((r) => r.name === role)) throw new Error(`存在しない役割です: ${role}`);
    db.prepare('INSERT INTO users (username, password_hash, role, active, created_at) VALUES (?, ?, ?, 1, ?)').run(username, hashPassword(password), role, now());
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

  type Session = { token: string; user: { id: number; username: string; role: string }; csrf: string };
  const sessionOf = (req: Request): Session | null => {
    const token = cookieOf(req, 'sid');
    if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
    const row = db.prepare('SELECT u.id, u.username, u.role, u.active, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sha256(token)) as Row | undefined;
    if (!row || Number(row.expires_at) < Date.now() || !row.active) return null;
    return { token, user: { id: Number(row.id), username: String(row.username), role: String(row.role) }, csrf: csrfOf(token) };
  };
  const failures = new Map<string, { n: number; until: number }>();
  const login = (username: string, password: string): { ok: true; token: string } | { ok: false; status: number; message: string } => {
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
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), Number(u!.id), Date.now() + ttl);
    audit(username, 'login', null, null);
    return { ok: true, token };
  };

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
  const create = (e: Entity, s: Session, input: Row): Result => {
    const { values, errors } = validateRecord(e, input, 'create');
    if (Object.keys(errors).length) return { ok: false, status: 422, code: 'invalid', message: '入力に誤りがあります', fields: errors };
    const cols = Object.keys(values);
    try {
      const r = db.prepare(`INSERT INTO t_${e.name} (${[...cols, 'revision', 'created_at', 'updated_at', 'created_by'].join(', ')}) VALUES (${[...cols, 0, 0, 0, 0].map(() => '?').join(', ')})`).run(...cols.map((c) => values[c]!), 1, now(), now(), s.user.username);
      const row = getRow(e, Number(r.lastInsertRowid))!;
      audit(s.user.username, 'create', e.name, Number(row.id), values);
      return { ok: true, row };
    } catch (err) {
      return dbFail(err);
    }
  };
  const update = (e: Entity, s: Session, id: number, revision: unknown, input: Row): Result => {
    const cur = getRow(e, id);
    if (!cur) return { ok: false, status: 404, code: 'not_found', message: '見つかりません' };
    if (typeof revision !== 'number' && !(typeof revision === 'string' && /^\d+$/.test(revision))) return { ok: false, status: 422, code: 'invalid', message: 'revision が必要です（読み込んだときの値）' };
    if (Number(revision) !== Number(cur.revision)) return { ok: false, status: 409, code: 'stale', message: '別の人が先に更新しました。読み込み直してください' };
    const { values, errors } = validateRecord(e, input, 'update');
    if (Object.keys(errors).length) return { ok: false, status: 422, code: 'invalid', message: '入力に誤りがあります', fields: errors };
    const cols = Object.keys(values);
    try {
      const r = db.prepare(`UPDATE t_${e.name} SET ${[...cols.map((c) => `${c} = ?`), 'revision = revision + 1', 'updated_at = ?'].join(', ')} WHERE id = ? AND revision = ?`).run(...cols.map((c) => values[c]!), now(), id, Number(revision));
      if (r.changes === 0) return { ok: false, status: 409, code: 'stale', message: '別の人が先に更新しました。読み込み直してください' };
      audit(s.user.username, 'update', e.name, id, values);
      return { ok: true, row: getRow(e, id)! };
    } catch (err) {
      return dbFail(err);
    }
  };
  const remove = (e: Entity, s: Session, id: number, revision: unknown): Result => {
    const cur = getRow(e, id);
    if (!cur) return { ok: false, status: 404, code: 'not_found', message: '見つかりません' };
    if (revision !== undefined && Number(revision) !== Number(cur.revision)) return { ok: false, status: 409, code: 'stale', message: '別の人が先に更新しました。読み込み直してください' };
    try {
      db.prepare(`DELETE FROM t_${e.name} WHERE id = ?`).run(id);
      audit(s.user.username, 'delete', e.name, id, outRow(e, cur));
      return { ok: true, row: cur };
    } catch (err) {
      return dbFail(err);
    }
  };
  const csvCell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // 表計算ソフトでの数式実行を防ぐ
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const readBody = async (req: Request): Promise<{ json?: Row; form?: URLSearchParams; error?: string }> => {
    const len = Number(req.headers.get('content-length') ?? 0);
    if (len > MAX_BODY) return { error: '送信内容が大きすぎます' };
    const raw = await req.text();
    if (raw.length > MAX_BODY) return { error: '送信内容が大きすぎます' };
    const type = req.headers.get('content-type') ?? '';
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
      if (!NO_BODY.has(method) && !sameOrigin(req)) return isApi ? apiError(403, 'forbidden', '別のサイトからの送信は受け付けません') : html(403, layout(spec, 'エラー', '<h1>別のサイトからの送信は受け付けません</h1>'));
      if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) return apiError(405, 'method_not_allowed', '許可されていないメソッドです');
      const body = NO_BODY.has(method) ? {} : await readBody(req);
      if (body.error) return isApi ? apiError(400, 'bad_request', body.error) : html(400, layout(spec, 'エラー', `<h1>${body.error}</h1>`));
      const input = (body.json ?? Object.fromEntries(body.form ?? [])) as Row;
      const tokenOk = (given: unknown) => {
        if (!s || typeof given !== 'string') return false;
        const a = Buffer.from(given);
        const b = Buffer.from(s.csrf);
        return a.length === b.length && timingSafeEqual(a, b);
      };

      // ---- ログイン・ログアウト
      if (method === 'POST' && (path === '/api/login' || path === '/login')) {
        const r = login(String(input.username ?? ''), String(input.password ?? ''));
        if (!r.ok) return isApi ? apiError(r.status, 'login_failed', r.message) : html(r.status, loginPage(spec, r.message));
        const cookie = { 'set-cookie': setCookie(r.token, ttl / 1000) };
        const user = db.prepare('SELECT username, role FROM users WHERE username = ?').get(String(input.username)) as Row;
        return isApi ? json(200, { user, csrf: csrfOf(r.token) }, cookie) : redirect('/app', cookie);
      }
      if (method === 'POST' && (path === '/api/logout' || path === '/logout')) {
        // 他のサイトからのログアウト要求を受け付けない（トークンが正しいときだけ処理する）
        if (s && !tokenOk(req.headers.get('x-csrf-token') ?? input._csrf)) return isApi ? apiError(403, 'csrf', 'CSRF トークンが正しくありません') : html(403, layout(spec, 'エラー', '<h1>画面の有効期限が切れました。読み込み直してください</h1>', { user: s.user, csrf: s.csrf }));
        if (s) {
          db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(s.token));
          audit(s.user.username, 'logout', null, null);
        }
        const clear = { 'set-cookie': setCookie('', 0) };
        return isApi ? json(200, { ok: true }, clear) : redirect('/login', clear);
      }
      if (method === 'GET' && path === '/login') return s ? redirect('/app') : html(200, loginPage(spec));
      if (method === 'GET' && path === '/') return redirect(s ? '/app' : '/login');

      // ---- ここから先はログインが必要
      if (!s) return isApi ? apiError(401, 'unauthorized', 'ログインが必要です') : redirect('/login');
      if (!NO_BODY.has(method) && !tokenOk(req.headers.get('x-csrf-token') ?? input._csrf)) return isApi ? apiError(403, 'csrf', 'CSRF トークンが正しくありません') : html(403, layout(spec, 'エラー', '<h1>画面の有効期限が切れました。読み込み直してください</h1>', { user: s.user, csrf: s.csrf }));
      const visible = spec.entities.filter((e) => can(spec, s.user.role, e.name, 'read'));
      const ctx: Ctx = { user: s.user, csrf: s.csrf, nav: visible };
      const allow = (e: Entity, a: Action) => can(spec, s.user.role, e.name, a);
      const id = (v: string | undefined) => (v && /^\d{1,15}$/.test(v) ? Number(v) : NaN);

      // ---- JSON API
      if (isApi) {
        if (method === 'GET' && path === '/api/me') return json(200, { user: s.user, csrf: s.csrf });
        if (method === 'GET' && path === '/api/meta') return json(200, { name: spec.name, entities: visible.map((e) => ({ ...e, can: (['read', 'create', 'update', 'delete'] as Action[]).filter((a) => allow(e, a)) })) });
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
      const e = byName.get(seg[1] ?? '');
      if (!e) return html(404, layout(spec, '見つかりません', '<h1>ページが見つかりません</h1>', ctx));
      const denied = () => html(403, layout(spec, '権限がありません', '<h1>この操作は許可されていません</h1>', ctx));
      const form = (values: Row, errors: Record<string, string>, extra: { id?: number; revision?: number; message?: string } = {}, status = 200) =>
        html(status, formPage(spec, e, ctx, { values, errors, refOptions: refOptions(e), canUpdate: allow(e, 'update'), canDelete: allow(e, 'delete'), ...extra }));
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
        if (seg.length === 4 && seg[3] === 'delete' && method === 'POST') {
          if (!allow(e, 'delete')) return denied();
          const r = remove(e, s, rid, input.revision);
          return r.ok ? redirect(`/app/${e.name}`) : html(r.status, layout(spec, 'エラー', `<h1>${r.message}</h1><p><a href="/app/${e.name}/${rid}">戻る</a></p>`, ctx));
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
    authenticate: (req) => {
      const s = sessionOf(req);
      return s ? { ...s.user, csrf: s.csrf } : null;
    },
    can: (role, entity, action) => can(spec, role, entity, action),
    spec,
  };
}
