import type { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { registerCrud } from './lib/crudResource';
import { createAuth } from './lib/authApi';
import { signJwt, verifyJwt } from './lib/jwt';
import { parseOrThrow, queryObject, v, type Infer } from './lib/validateInput';
import { serveStatic } from './lib/staticFiles';
import { createIdempotency } from './lib/idempotency';
import { encodeShiftJis, parseCsvObjects, stringifyCsv } from './lib/csv';
import { generateStorageKey, sanitizeFilename, validateUpload } from './lib/fileValidation';
import { generatePin, hashPin, isLocked, onFailure, verifyPin } from './lib/pin';
import { allowedNext, hhmm, type Punch, type PunchKind } from './lib/workHours';
import { jstDateOf } from './lib/bookingSlots';
import { transaction, withActor } from './lib/sqliteDb';
import { clientAttendance, type ClientRow, type EmployeeAttendance } from './attendance';
import { clientRepo, userStore, type Client, type Role } from './repos';

export type AppConfig = {
  db: DatabaseSync; jwtSecret: string; pinPepper: string; docsDir: string;
  now?: () => Date; publicDir?: string; log?: (l: Record<string, unknown>) => void;
  rate?: { global?: number }; maxDocBytes?: number;
};

const EMP_ISS = 'kintai-hub-employee';
const clientCreate = v.object({ code: v.string({ pattern: /^[A-Z0-9]{2,12}$/ }), name: v.string({ max: 100 }), closingDay: v.number({ int: true, min: 0, max: 28 }).default(0), roundUnitMin: v.number({ int: true, min: 1, max: 30 }).default(1), breakMinutes: v.number({ int: true, min: 0, max: 180 }).default(60), breakAfterMin: v.number({ int: true, min: 0, max: 1440 }).default(360), legalHolidayWeekday: v.number({ int: true, min: -1, max: 6 }).default(0) });
const clientUpdate = v.object({ name: v.string({ max: 100 }).optional(), closingDay: v.number({ int: true, min: 0, max: 28 }).optional(), roundUnitMin: v.number({ int: true, min: 1, max: 30 }).optional(), breakMinutes: v.number({ int: true, min: 0, max: 180 }).optional(), breakAfterMin: v.number({ int: true, min: 0, max: 1440 }).optional(), legalHolidayWeekday: v.number({ int: true, min: -1, max: 6 }).optional() });
const month = v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ });
const iso = (d: Date) => d.toISOString();

const userOf = (c: Ctx) => c.state.user as { id: string; email: string; role: Role };
const needAdmin = (c: Ctx) => { if (userOf(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden'); };
const actorOf = (c: Ctx) => `user:${userOf(c).id}`;
const clientByCode = (db: DatabaseSync, code: string) => db.prepare('SELECT * FROM clients WHERE code = ?').get(code) as ClientRow | undefined;
const clientById = (db: DatabaseSync, id: string) => {
  const r = db.prepare('SELECT * FROM clients WHERE id = ?').get(Number(id)) as ClientRow | undefined;
  if (!r) throw new HttpError(404, '顧問先が見つかりません', 'not_found');
  return r;
};

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'kintai-hub', allowRegistration: false, now: () => now().getTime() });
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(3_000_000));
  // 打刻は始業時刻に同じ拠点（同じ IP）から集中する。1 つの IP の上限は余裕を持たせ、不正対策は社員単位のロックで行う
  app.use(rateLimit({ limit: cfg.rate?.global ?? 6000, windowMs: 60_000 }));
  app.use(serveStatic(cfg.publicDir ?? 'dist/public'));

  // 認証の振り分け: 社員（/api/punch*, /api/me/*）、API キー（/api/v1/*）、スタッフ（それ以外の /api）
  const employeeMw = async (c: Ctx, next: () => Promise<Response>) => {
    const m = /^Bearer ([\w.-]+)$/.exec(c.req.headers.get('authorization') ?? '');
    try {
      const claims = await verifyJwt(m?.[1] ?? '', cfg.jwtSecret, { issuer: EMP_ISS, audience: 'employee', requireExp: true, now: now().getTime() });
      const e = db.prepare("SELECT e.id, e.code, e.name, e.client_id, c.code AS client_code, c.name AS client_name FROM employees e JOIN clients c ON c.id = e.client_id WHERE e.id = ? AND e.status = 'active'").get(Number(claims.sub)) as { id: number; code: string; name: string; client_id: number; client_code: string; client_name: string } | undefined;
      if (!e) throw new Error('gone');
      c.state.employee = e;
    } catch {
      return json({ error: { code: 'unauthorized', message: '認証が必要です' } }, { status: 401 });
    }
    return next();
  };
  app.use(async (c, next) => {
    const p = c.url.pathname;
    if (!p.startsWith('/api/')) return next();
    if (p === '/api/punch/login' || p.startsWith('/api/v1/') || p === '/api/auth/login') return next();
    if (p === '/api/punch' || p.startsWith('/api/punch/') || p.startsWith('/api/me/')) return employeeMw(c, next); // '/api/punches/...'（スタッフ用）を巻き込まないよう区切りまで比較
    return auth.authenticate()(c, next);
  });

  app.get('/healthz', () => { db.prepare('SELECT 1').get(); return json({ status: 'ok' }); });
  auth.register(app, '/api/auth');

  // ================= 社員の打刻 =================
  const loginBody = v.object({ clientCode: v.string({ max: 12 }), employeeCode: v.string({ max: 20 }), pin: v.string({ pattern: /^\d{4,12}$/ }) });
  app.post('/api/punch/login', async (c) => {
    const b = parseOrThrow(loginBody, await readJson(c.req));
    const t = now().getTime();
    const row = db.prepare("SELECT e.id, e.pin_hash, e.failed_count, e.locked_until, e.status FROM employees e JOIN clients c ON c.id = e.client_id WHERE c.code = ? AND e.code = ?").get(b.clientCode.toUpperCase(), b.employeeCode) as { id: number; pin_hash: string; failed_count: number; locked_until: string | null; status: string } | undefined;
    const fail = () => new HttpError(401, '会社コード・社員番号・暗証番号のいずれかが正しくありません', 'invalid_credentials');
    if (!row || row.status !== 'active') { hashPin(cfg.pinPepper, 'dummy', b.pin); throw fail(); } // 存在有無を応答や時間で区別させない
    const state = { failedCount: row.failed_count, lockedUntil: row.locked_until ? Date.parse(row.locked_until) : null };
    if (isLocked(state, t)) throw new HttpError(429, '暗証番号の誤入力が続いたためロックされています。しばらくしてからお試しください', 'locked');
    if (!verifyPin(cfg.pinPepper, `employee:${row.id}`, b.pin, row.pin_hash)) {
      const s = onFailure(state, t);
      db.prepare('UPDATE employees SET failed_count = ?, locked_until = ? WHERE id = ?').run(s.failedCount, s.lockedUntil ? new Date(s.lockedUntil).toISOString() : null, row.id);
      throw fail();
    }
    db.prepare('UPDATE employees SET failed_count = 0, locked_until = NULL WHERE id = ?').run(row.id);
    const token = await signJwt({ sub: String(row.id), iss: EMP_ISS, aud: 'employee' }, cfg.jwtSecret, { expiresInSec: 12 * 3600, now: t });
    return json({ accessToken: token, expiresIn: 12 * 3600 });
  });

  type Emp = { id: number; code: string; name: string; client_id: number; client_code: string; client_name: string };
  const emp = (c: Ctx) => c.state.employee as Emp;
  const recentPunches = (id: number, hours = 36) => (db.prepare('SELECT id, kind, at FROM punches WHERE employee_id = ? AND voided_at IS NULL AND at >= ? ORDER BY at, id').all(id, iso(new Date(now().getTime() - hours * 3600_000))) as { id: number; kind: PunchKind; at: string }[]);
  const toPunches = (rows: { kind: PunchKind; at: string }[]): Punch[] => rows.map((r) => ({ kind: r.kind, at: new Date(r.at) }));
  app.get('/api/punch/status', (c) => {
    const e = emp(c); const rows = recentPunches(e.id);
    return json({ employee: { code: e.code, name: e.name, clientName: e.client_name }, now: iso(now()), punches: rows.filter((r) => jstDateOf(new Date(r.at)) === jstDateOf(now())), allowed: allowedNext(toPunches(rows)) });
  });
  const idem = createIdempotency<{ id: number; kind: PunchKind; at: string }>();
  app.post('/api/punch', async (c) => {
    const e = emp(c);
    const key = c.req.headers.get('idempotency-key');
    if (!key || key.length > 100) throw new HttpError(400, 'Idempotency-Key ヘッダーが必要です', 'idempotency_key_required');
    const { kind } = parseOrThrow(v.object({ kind: v.enum(['in', 'out', 'break_start', 'break_end'] as const) }), await readJson(c.req));
    // 端末の再送（電波不良での連打・再読み込み）は同じ結果を返す。再起動後も DB の一意制約（employee_id + key）で 1 回にする
    const res = await idem.run(`${e.id}:${key}`, kind, async () => withActor(db, `employee:${e.id}`, () => transaction(db, () => {
      const dup = db.prepare('SELECT id, kind, at FROM punches WHERE employee_id = ? AND idempotency_key = ?').get(e.id, key) as { id: number; kind: PunchKind; at: string } | undefined;
      if (dup) { if (dup.kind !== kind) throw new HttpError(422, '同じ Idempotency-Key で内容の異なるリクエストです', 'idempotency_conflict'); return dup; }
      if (!allowedNext(toPunches(recentPunches(e.id))).includes(kind)) throw new HttpError(409, `この操作はできません。今できる操作: ${allowedNext(toPunches(recentPunches(e.id))).map((k) => LABEL[k]).join('・')}`, 'invalid_sequence');
      const at = iso(now());
      const r = db.prepare("INSERT INTO punches (employee_id, kind, at, source, idempotency_key, created_by) VALUES (?, ?, ?, 'web', ?, ?)").run(e.id, kind, at, key, `employee:${e.id}`);
      return { id: Number(r.lastInsertRowid), kind, at };
    })));
    return json({ ...res, allowed: allowedNext(toPunches(recentPunches(e.id))) }, { status: 201 });
  });
  const LABEL: Record<PunchKind, string> = { in: '出勤', out: '退勤', break_start: '休憩開始', break_end: '休憩終了' };

  app.get('/api/me/attendance', (c) => {
    const e = emp(c);
    const { m } = parseOrThrow(v.object({ m: month }), { m: queryObject(c.url).month });
    const r = clientAttendance(db, clientById(db, String(e.client_id)), m, e.id).rows[0];
    return json({ month: m, summary: r?.summary ?? null, days: (r?.days ?? []).map(dayJson) });
  });
  app.get('/api/me/documents', (c) => json({ items: db.prepare("SELECT id, title, created_at AS createdAt FROM documents WHERE employee_id = ? AND status = 'published' ORDER BY id DESC LIMIT 100").all(emp(c).id) }));
  app.get('/api/me/documents/:id/file', (c) => {
    const d = db.prepare("SELECT id, storage_key, original_name FROM documents WHERE id = ? AND employee_id = ? AND status = 'published'").get(Number(c.params.id), emp(c).id) as { id: number; storage_key: string; original_name: string } | undefined;
    if (!d) throw new HttpError(404, '書類が見つかりません', 'not_found'); // 他人の書類は「存在しない」と同じ応答にする
    db.prepare('INSERT INTO document_downloads (document_id, at, ip) VALUES (?, ?, ?)').run(d.id, iso(now()), c.req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null);
    return fileResponse(join(cfg.docsDir, d.storage_key), d.original_name);
  });

  // ================= スタッフ: 顧問先・社員 =================
  registerCrud<Client, Infer<typeof clientCreate>, Infer<typeof clientUpdate>>(app, '/api/clients', {
    repo: clientRepo(db), createSchema: clientCreate, updateSchema: clientUpdate, sortable: ['code', 'name'], filterable: ['q'],
    authorize: (c, a) => { if (a !== 'list' && a !== 'read') needAdmin(c); },
  });
  app.get('/api/clients/:id/employees', (c) => {
    const cl = clientById(db, c.params.id!);
    const q = parseOrThrow(v.object({ q: v.string({ max: 50 }).optional(), limit: v.number({ int: true, min: 1, max: 200, coerce: true }).default(50), offset: v.number({ int: true, min: 0, coerce: true }).default(0) }), queryObject(c.url));
    const like = q.q ? `%${q.q.replace(/[\\%_]/g, (x) => `\\${x}`)}%` : null;
    const w = "WHERE client_id = :cid AND (:like IS NULL OR code LIKE :like ESCAPE '\\' OR name LIKE :like ESCAPE '\\')";
    const total = (db.prepare(`SELECT count(*) AS n FROM employees ${w}`).get({ cid: cl.id, like }) as { n: number }).n;
    return json({ total, items: db.prepare(`SELECT id, code, name, status, locked_until AS lockedUntil FROM employees ${w} ORDER BY code LIMIT :limit OFFSET :offset`).all({ cid: cl.id, like, limit: q.limit, offset: q.offset }) });
  });
  const makeCredentials = (rows: { id: number; code: string; name: string; pin: string }[]) => stringifyCsv([['社員番号', '氏名', '暗証番号'], ...rows.map((r) => [r.code, r.name, r.pin])], { bom: true });
  /** 社員の一括登録・更新（CSV: code,name）。新規には暗証番号を発行し、結果の CSV で 1 度だけ返す。 */
  app.post('/api/clients/:id/employees/import', async (c) => {
    const cl = clientById(db, c.params.id!);
    const text = await c.req.text();
    if (new TextEncoder().encode(text).byteLength > 2_000_000) throw new HttpError(413, 'ファイルが大きすぎます', 'payload_too_large');
    let rows: Record<string, string>[];
    try { rows = parseCsvObjects(text.replace(/^﻿/, ''), { maxRows: 5000 }); } catch (e) { throw new HttpError(422, `CSV を読み取れません: ${(e as Error).message}`, 'invalid_csv'); }
    const errors: { row: number; message: string }[] = [];
    const seen = new Set<string>();
    const valid: { code: string; name: string }[] = [];
    rows.forEach((r, i) => {
      const code = (r.code ?? r['社員番号'] ?? '').normalize('NFKC').trim(), name = (r.name ?? r['氏名'] ?? '').trim();
      if (!code || code.length > 20 || !/^[\w-]+$/.test(code)) return void errors.push({ row: i + 2, message: '社員番号は英数字・ハイフン・アンダースコアで20文字以内にしてください' });
      if (!name || [...name].length > 100) return void errors.push({ row: i + 2, message: '氏名を100文字以内で入力してください' });
      if (seen.has(code)) return void errors.push({ row: i + 2, message: `社員番号 ${code} がファイル内で重複しています` });
      seen.add(code); valid.push({ code, name });
    });
    if (errors.length) throw new HttpError(422, `${errors.length} 行にエラーがあります。1 行も登録していません`, 'invalid_rows', errors.slice(0, 50)); // 部分的に登録しない（やり直しやすい）
    const created: { id: number; code: string; name: string; pin: string }[] = [];
    let updated = 0;
    withActor(db, actorOf(c), () => transaction(db, () => {
      const find = db.prepare('SELECT id FROM employees WHERE client_id = ? AND code = ?');
      const upd = db.prepare("UPDATE employees SET name = ?, status = 'active', version = version + 1 WHERE id = ?");
      const ins = db.prepare("INSERT INTO employees (client_id, code, name, pin_hash) VALUES (?, ?, ?, '')");
      const setPin = db.prepare('UPDATE employees SET pin_hash = ? WHERE id = ?');
      for (const r of valid) {
        const ex = find.get(cl.id, r.code) as { id: number } | undefined;
        if (ex) { upd.run(r.name, ex.id); updated++; continue; }
        const id = Number(ins.run(cl.id, r.code, r.name).lastInsertRowid);
        const pin = generatePin(6);
        setPin.run(hashPin(cfg.pinPepper, `employee:${id}`, pin), id);
        created.push({ id, ...r, pin });
      }
    }));
    return json({ created: created.length, updated, credentialsCsv: created.length ? makeCredentials(created) : null }, { headers: { 'cache-control': 'no-store' } });
  });
  app.post('/api/employees/:id/reset-pin', (c) => {
    const e = db.prepare('SELECT id, code, name FROM employees WHERE id = ?').get(Number(c.params.id)) as { id: number; code: string; name: string } | undefined;
    if (!e) throw new HttpError(404, '社員が見つかりません', 'not_found');
    const pin = generatePin(6);
    withActor(db, actorOf(c), () => db.prepare('UPDATE employees SET pin_hash = ?, failed_count = 0, locked_until = NULL, version = version + 1 WHERE id = ?').run(hashPin(cfg.pinPepper, `employee:${e.id}`, pin), e.id));
    return json({ code: e.code, name: e.name, pin }, { headers: { 'cache-control': 'no-store' } });
  });
  app.patch('/api/employees/:id', async (c) => {
    const { status } = parseOrThrow(v.object({ status: v.enum(['active', 'retired'] as const) }), await readJson(c.req));
    if (withActor(db, actorOf(c), () => db.prepare('UPDATE employees SET status = ?, version = version + 1 WHERE id = ?').run(status, Number(c.params.id)).changes) === 0) throw new HttpError(404, '社員が見つかりません', 'not_found');
    return json({ id: c.params.id, status });
  });

  // 打刻の修正（本人の申告に基づく補正）。理由必須・削除は取り消し印で履歴を残す
  app.get('/api/employees/:id/punches', (c) => {
    const { from, to } = parseOrThrow(v.object({ from: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }), to: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }) }), queryObject(c.url));
    return json({ items: db.prepare('SELECT id, kind, at, source, note, voided_at AS voidedAt, void_reason AS voidReason FROM punches WHERE employee_id = ? AND at >= ? AND at < ? ORDER BY at, id').all(Number(c.params.id), new Date(`${from}T00:00:00+09:00`).toISOString(), new Date(`${to}T24:00:00+09:00`).toISOString()) });
  });
  app.post('/api/employees/:id/punches', async (c) => {
    const b = parseOrThrow(v.object({ kind: v.enum(['in', 'out', 'break_start', 'break_end'] as const), at: v.string({ pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/ }), note: v.string({ max: 200 }) }), await readJson(c.req));
    const at = new Date(`${b.at}:00+09:00`);
    if (Number.isNaN(at.getTime())) throw new HttpError(422, '日時が正しくありません', 'validation_error');
    if (at.getTime() > now().getTime() + 5 * 60_000) throw new HttpError(422, '未来の日時は登録できません', 'validation_error');
    if (!db.prepare('SELECT 1 FROM employees WHERE id = ?').get(Number(c.params.id))) throw new HttpError(404, '社員が見つかりません', 'not_found');
    const id = withActor(db, actorOf(c), () => Number(db.prepare("INSERT INTO punches (employee_id, kind, at, source, note, created_by) VALUES (?, ?, ?, 'staff', ?, ?)").run(Number(c.params.id), b.kind, iso(at), b.note, actorOf(c)).lastInsertRowid));
    return json({ id }, { status: 201 });
  });
  app.delete('/api/punches/:id', async (c) => {
    const { reason } = parseOrThrow(v.object({ reason: v.string({ max: 200 }) }), await readJson(c.req));
    const r = withActor(db, actorOf(c), () => db.prepare('UPDATE punches SET voided_at = ?, void_reason = ? WHERE id = ? AND voided_at IS NULL').run(iso(now()), reason, Number(c.params.id)));
    if (r.changes === 0) throw new HttpError(404, '打刻が見つからないか、既に取り消されています', 'not_found');
    return new Response(null, { status: 204 });
  });

  // ================= スタッフ: 月次集計 =================
  const dayJson = (d: EmployeeAttendance['days'][number]) => ({ date: d.workDate, start: iso(d.start), end: d.end ? iso(d.end) : null, workMinutes: d.workMinutes, breakMinutes: d.breakMinutes, nightMinutes: d.nightMinutes, overtimeMinutes: d.overtimeMinutes, legalHolidayMinutes: d.legalHolidayMinutes, issues: d.issues });
  const summaryJson = (r: EmployeeAttendance) => ({ employeeId: r.employeeId, code: r.code, name: r.name, ...r.summary });
  app.get('/api/clients/:id/attendance', (c) => {
    const { m } = parseOrThrow(v.object({ m: month }), { m: queryObject(c.url).month });
    const a = clientAttendance(db, clientById(db, c.params.id!), m);
    return json({ month: m, from: a.from, to: a.to, items: a.rows.map(summaryJson), issueCount: a.rows.reduce((n, r) => n + r.summary.issueDays, 0) });
  });
  const csvQuery = v.object({ month, encoding: v.enum(['utf8', 'sjis'] as const).default('utf8'), unit: v.enum(['hhmm', 'decimal'] as const).default('hhmm'), detail: v.boolean({ coerce: true }).default(false) });
  /** 給与ソフト取り込み用 CSV。encoding=sjis で Shift_JIS（BOM なし）、unit=decimal で 7.50 のような小数時間。 */
  const attendanceCsv = (client: ClientRow, q: Infer<typeof csvQuery>) => {
    const a = clientAttendance(db, client, q.month);
    const t = (min: number) => (q.unit === 'decimal' ? (min / 60).toFixed(2) : hhmm(min));
    const rows: unknown[][] = q.detail
      ? [['社員番号', '氏名', '日付', '出勤', '退勤', '労働', '休憩', '深夜', '法定外残業', '法定休日', '要確認'], ...a.rows.flatMap((r) => r.days.map((d) => [r.code, r.name, d.workDate, jstHm(d.start), d.end ? jstHm(d.end) : '', t(d.workMinutes), t(d.breakMinutes), t(d.nightMinutes), t(d.overtimeMinutes), t(d.legalHolidayMinutes), d.issues.join(' ')]))]
      : [['社員番号', '氏名', '出勤日数', '総労働時間', '休憩', '深夜', '法定外残業', '(うち60時間超)', '法定休日', '要確認の日数'], ...a.rows.map((r) => [r.code, r.name, r.summary.workDays, t(r.summary.workMinutes), t(r.summary.breakMinutes), t(r.summary.nightMinutes), t(r.summary.overtimeMinutes), t(r.summary.overtimeOver60Minutes), t(r.summary.legalHolidayMinutes), r.summary.issueDays])];
    const name = `attendance-${client.code}-${q.month}${q.detail ? '-detail' : ''}.csv`;
    const text = stringifyCsv(rows, { bom: q.encoding === 'utf8', guardFormulas: true });
    const body = q.encoding === 'sjis' ? encodeShiftJis(text, { onUnmappable: 'replace' }) : text;
    return new Response(body as BodyInit, { headers: { 'content-type': `text/csv; charset=${q.encoding === 'sjis' ? 'shift_jis' : 'utf-8'}`, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store' } });
  };
  const jstHm = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(11, 16);
  app.get('/api/clients/:id/attendance.csv', (c) => attendanceCsv(clientById(db, c.params.id!), parseOrThrow(csvQuery, { ...queryObject(c.url), month: queryObject(c.url).month })));

  // ================= スタッフ: 書類の配布（誤送信防止つき） =================
  const maxDoc = cfg.maxDocBytes ?? 5_000_000;
  app.post('/api/documents', async (c) => {
    let form: FormData;
    try { form = await c.req.formData(); } catch { throw new HttpError(400, 'フォームの形式が正しくありません', 'invalid_form'); }
    const file = form.get('file');
    const employeeId = Number(form.get('employeeId'));
    if (!(file instanceof File) || !Number.isInteger(employeeId)) throw new HttpError(422, '宛先の社員とファイルを指定してください', 'validation_error');
    const e = db.prepare('SELECT e.id, e.code, e.name, e.client_id, c.code AS client_code FROM employees e JOIN clients c ON c.id = e.client_id WHERE e.id = ?').get(employeeId) as { id: number; code: string; name: string; client_id: number; client_code: string } | undefined;
    if (!e) throw new HttpError(404, '宛先の社員が見つかりません', 'not_found');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const chk = validateUpload({ name: file.name, size: bytes.byteLength, head: bytes.slice(0, 16) }, { maxBytes: maxDoc, allowedMimes: ['application/pdf'] });
    if (!chk.ok) throw new HttpError(422, { too_large: 'ファイルが大きすぎます（上限 5MB）', empty: 'ファイルが空です', unknown_type: 'PDF ファイルを選んでください', type_not_allowed: 'PDF ファイルのみアップロードできます', extension_mismatch: '拡張子と中身が一致しません' }[chk.reason], 'invalid_file');
    // 誤送信チェック①: ファイル名「顧問先コード_社員番号_YYYYMM.pdf」が宛先と一致していること
    const m = /^([A-Za-z0-9]+)_([\w-]+)_(\d{6})\.pdf$/i.exec(file.name.normalize('NFKC'));
    if (!m) throw new HttpError(422, 'ファイル名は「顧問先コード_社員番号_YYYYMM.pdf」にしてください', 'filename_format');
    if (m[1]!.toUpperCase() !== e.client_code || m[2]!.toLowerCase() !== e.code.toLowerCase()) throw new HttpError(422, `宛先（${e.client_code}・${e.code}・${e.name}）とファイル名（${m[1]}・${m[2]}）が一致しません。宛先を確認してください`, 'recipient_mismatch');
    const sha = createHash('sha256').update(bytes).digest('hex');
    if (db.prepare('SELECT 1 FROM documents WHERE employee_id = ? AND sha256 = ? AND status <> ?').get(e.id, sha, 'rejected')) throw new HttpError(409, '同じファイルが既にアップロードされています', 'duplicate_document');
    const key = generateStorageKey('documents', 'pdf', now());
    mkdirSync(dirname(join(cfg.docsDir, key)), { recursive: true });
    writeFileSync(join(cfg.docsDir, key), bytes, { flag: 'wx' });
    const title = String(form.get('title') ?? '').trim().slice(0, 100) || `${m[3]!.slice(0, 4)}年${Number(m[3]!.slice(4))}月分`;
    const id = withActor(db, actorOf(c), () => Number(db.prepare('INSERT INTO documents (client_id, employee_id, title, original_name, storage_key, sha256, size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(e.client_id, e.id, title, sanitizeFilename(file.name), key, sha, bytes.byteLength, Number(userOf(c).id)).lastInsertRowid));
    return json({ id, status: 'pending_review', recipient: { clientCode: e.client_code, employeeCode: e.code, name: e.name } }, { status: 201 });
  });
  app.get('/api/documents', (c) => {
    const q = parseOrThrow(v.object({ status: v.enum(['pending_review', 'published', 'rejected'] as const).default('pending_review'), limit: v.number({ int: true, min: 1, max: 100, coerce: true }).default(50), offset: v.number({ int: true, min: 0, coerce: true }).default(0) }), queryObject(c.url));
    return json({ items: db.prepare(`SELECT d.id, d.title, d.original_name AS fileName, d.status, d.created_at AS createdAt, d.uploaded_by AS uploadedBy, c.code AS clientCode, c.name AS clientName, e.code AS employeeCode, e.name AS employeeName
      FROM documents d JOIN employees e ON e.id = d.employee_id JOIN clients c ON c.id = d.client_id WHERE d.status = ? ORDER BY d.id DESC LIMIT ? OFFSET ?`).all(q.status, q.limit, q.offset) });
  });
  app.get('/api/documents/:id/file', (c) => {
    const d = db.prepare('SELECT storage_key, original_name FROM documents WHERE id = ?').get(Number(c.params.id)) as { storage_key: string; original_name: string } | undefined;
    if (!d) throw new HttpError(404, '書類が見つかりません', 'not_found');
    return fileResponse(join(cfg.docsDir, d.storage_key), d.original_name);
  });
  // 誤送信チェック②: アップロードした本人は承認できない（別のスタッフが宛先とプレビューを確認して公開する）
  const review = (status: 'published' | 'rejected') => async (c: Ctx) => {
    const d = db.prepare('SELECT id, status, uploaded_by FROM documents WHERE id = ?').get(Number(c.params.id)) as { id: number; status: string; uploaded_by: number } | undefined;
    if (!d) throw new HttpError(404, '書類が見つかりません', 'not_found');
    if (d.status !== 'pending_review') throw new HttpError(409, '承認待ちの書類ではありません', 'invalid_state');
    if (d.uploaded_by === Number(userOf(c).id)) throw new HttpError(403, 'アップロードした本人は承認できません。別のスタッフに確認を依頼してください', 'self_approval');
    withActor(db, actorOf(c), () => db.prepare('UPDATE documents SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ? AND status = ?').run(status, Number(userOf(c).id), iso(now()), d.id, 'pending_review'));
    return json({ id: d.id, status });
  };
  app.post('/api/documents/:id/approve', review('published'));
  app.post('/api/documents/:id/reject', review('rejected'));

  // ================= API キーと外部連携 =================
  app.post('/api/api-keys', async (c) => {
    needAdmin(c);
    const b = parseOrThrow(v.object({ name: v.string({ max: 100 }), clientCode: v.string({ max: 12 }).optional() }), await readJson(c.req));
    const cl = b.clientCode ? clientByCode(db, b.clientCode.toUpperCase()) : undefined;
    if (b.clientCode && !cl) throw new HttpError(404, '顧問先が見つかりません', 'not_found');
    const key = `kh_${randomBytes(24).toString('base64url')}`;
    const id = withActor(db, actorOf(c), () => Number(db.prepare('INSERT INTO api_keys (name, key_hash, client_id) VALUES (?, ?, ?)').run(b.name, sha256(key), cl?.id ?? null).lastInsertRowid));
    return json({ id, key, note: 'このキーは今回しか表示されません' }, { status: 201, headers: { 'cache-control': 'no-store' } });
  });
  app.get('/api/api-keys', (c) => { needAdmin(c); return json({ items: db.prepare('SELECT id, name, client_id AS clientId, created_at AS createdAt, revoked_at AS revokedAt FROM api_keys ORDER BY id').all() }); });
  app.delete('/api/api-keys/:id', (c) => { needAdmin(c); db.prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(iso(now()), Number(c.params.id)); return new Response(null, { status: 204 }); });
  const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
  const keyLimiter = rateLimit({ limit: 120, windowMs: 60_000, key: (c) => `key:${c.req.headers.get('authorization') ?? ''}` });
  /** 給与ソフト等からの取得 API。キーに顧問先が紐付いていれば、その顧問先のデータだけ読める。 */
  app.get('/api/v1/attendance', async (c) => keyLimiter(c, async () => {
    const m = /^Bearer (kh_[\w-]+)$/.exec(c.req.headers.get('authorization') ?? '');
    const k = m && (db.prepare('SELECT client_id FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL').get(sha256(m[1]!)) as { client_id: number | null } | undefined);
    if (!k) return json({ error: { code: 'unauthorized', message: 'API キーが正しくありません' } }, { status: 401, headers: { 'www-authenticate': 'Bearer' } });
    const q = parseOrThrow(v.object({ clientCode: v.string({ max: 12 }), month, format: v.enum(['json', 'csv'] as const).default('json') }), queryObject(c.url));
    const cl = clientByCode(db, q.clientCode.toUpperCase());
    if (!cl || (k.client_id !== null && k.client_id !== cl.id)) throw new HttpError(404, '顧問先が見つかりません', 'not_found'); // 権限外は存在しないものとして扱う
    if (q.format === 'csv') return attendanceCsv(cl, { month: q.month, encoding: 'utf8', unit: 'decimal', detail: false });
    const a = clientAttendance(db, cl, q.month);
    return json({ clientCode: cl.code, month: q.month, from: a.from, to: a.to, employees: a.rows.map(summaryJson) });
  }));

  app.get('/api/audit-log', (c) => {
    needAdmin(c);
    const q = parseOrThrow(v.object({ table: v.string({ pattern: /^[a-z_]+$/ }).optional(), rowId: v.string({ pattern: /^\d+$/ }).optional() }), queryObject(c.url));
    return json({ items: db.prepare('SELECT id, table_name AS tableName, row_id AS rowId, action, old_values AS oldValues, new_values AS newValues, actor, changed_at AS changedAt FROM audit_log WHERE (:t IS NULL OR table_name = :t) AND (:r IS NULL OR row_id = :r) ORDER BY id DESC LIMIT 100').all({ t: q.table ?? null, r: q.rowId ?? null }) });
  });

  return { app, users };
}

/** 配布書類の返却: 常にダウンロード扱い・キャッシュ禁止・MIME 推測禁止。日本語ファイル名は RFC 5987 で渡す。 */
function fileResponse(path: string, name: string): Response {
  let data: Buffer;
  try { data = readFileSync(path); } catch { throw new HttpError(404, '書類が見つかりません', 'not_found'); }
  return new Response(data as unknown as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="document.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
