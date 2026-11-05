import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { openDb } from '../src/db';
import { createTestClient, expectApiError, type TestClient } from '../src/lib/apiTestKit';
import { hashPassword } from '../src/lib/passwordHash';
import { decodeShiftJis } from '../src/lib/csv';

const SECRET = 'test-secret-test-secret-test-secret-1234';
const PW = 'correct-horse-battery';
let clock = new Date('2030-03-31T12:00:00Z');

async function setup() {
  const db = openDb(':memory:', 'db');
  const docsDir = mkdtempSync(join(tmpdir(), 'kh-docs-'));
  clock = new Date('2030-03-31T12:00:00Z');
  const { app, users } = buildApp({ db, jwtSecret: SECRET, pinPepper: 'pepper-pepper-pepper-1234', docsDir, publicDir: '/nonexistent', log: () => undefined, now: () => clock });
  users.createWithRole('admin@example.com', await hashPassword(PW), 'admin');
  users.createWithRole('op1@example.com', await hashPassword(PW), 'operator');
  users.createWithRole('op2@example.com', await hashPassword(PW), 'operator');
  const staff = async (email: string) => { const c = createTestClient(app); const r = await c.post('/api/auth/login', { email, password: PW }); expect(r.status, JSON.stringify(r.body)).toBe(200); c.setToken(r.body.accessToken); return c; };
  return { db, app, docsDir, staff, anon: () => createTestClient(app) };
}
const csvOf = (rows: string[]) => `code,name\n${rows.join('\n')}\n`;
const importCsv = (app: { fetch(r: Request): Promise<Response> }, token: string, clientId: number | string, body: string) =>
  app.fetch(new Request(`http://t/api/clients/${clientId}/employees/import`, { method: 'POST', body, headers: { 'content-type': 'text/csv', authorization: `Bearer ${token}` } }));
const tokenOf = (c: TestClient) => (c as unknown as { __t?: string }).__t;
async function withToken(app: { fetch(r: Request): Promise<Response> }, email: string) {
  const r = await (await app.fetch(new Request('http://t/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: PW }), headers: { 'content-type': 'application/json' } }))).json();
  return r.accessToken as string;
}
void tokenOf;

async function withClient() {
  const s = await setup();
  const admin = await s.staff('admin@example.com');
  const cl = (await admin.post('/api/clients', { code: 'ACME', name: 'アクメ商事', closingDay: 0 })).body;
  const token = await withToken(s.app, 'admin@example.com');
  const imp = await (await importCsv(s.app, token, cl.id, csvOf(['001,山田 太郎', '002,佐藤 花子']))).json();
  const pins = Object.fromEntries((imp.credentialsCsv as string).replace('﻿', '').trim().split('\r\n').slice(1).map((l: string) => l.split(',')).map(([code, , pin]: string[]) => [code, pin]));
  const empLogin = async (code: string, pin = pins[code]) => { const c = s.anon(); const r = await c.post('/api/punch/login', { clientCode: 'ACME', employeeCode: code, pin }); if (r.status === 200) c.setToken(r.body.accessToken); return { c, r }; };
  return { ...s, admin, cl, token, pins, empLogin };
}

describe('認証と権限', () => {
  it('未認証は 401。社員のトークンではスタッフ API を呼べない。自己登録はできない', async () => {
    const { anon, empLogin } = await withClient();
    expectApiError(await anon().get('/api/clients'), 401);
    const { c } = await empLogin('001');
    expectApiError(await c.get('/api/clients'), 401);
    expect((await anon().post('/api/auth/register', { email: 'x@example.com', password: PW })).status).not.toBe(201);
  });
  it('顧問先の作成・変更は管理者のみ', async () => {
    const s = await setup();
    const op = await s.staff('op1@example.com');
    expectApiError(await op.post('/api/clients', { code: 'ZZ', name: 'x' }), 403);
    expect((await op.get('/api/clients')).status).toBe(200);
    expectApiError(await (await s.staff('admin@example.com')).post('/api/clients', { code: 'bad code', name: 'x' }), 422);
  });
});

describe('社員の一括登録', () => {
  it('エラー行があれば 1 行も登録しない。重複・不正な番号を行番号つきで返す', async () => {
    const { app, token, cl, db } = await withClient();
    const r = await importCsv(app, token, cl.id, csvOf(['003,新人 一', ',名前なし', '003,重複', 'a b,空白入り']));
    expect(r.status).toBe(422);
    const body = await r.json();
    expect(body.error.details.map((d: { row: number }) => d.row)).toEqual([3, 4, 5]);
    expect((db.prepare('SELECT count(*) AS n FROM employees').get() as { n: number }).n).toBe(2);
  });
  it('再取り込みは氏名の更新と復職のみ。既存社員に新しい暗証番号を発行しない', async () => {
    const { app, token, cl, db } = await withClient();
    db.prepare("UPDATE employees SET status = 'retired' WHERE code = '002'").run();
    const r = await (await importCsv(app, token, cl.id, csvOf(['001,山田 太郎（改姓）', '002,佐藤 花子', '003,新人 一']))).json();
    expect(r).toMatchObject({ created: 1, updated: 2 });
    expect(r.credentialsCsv).toContain('003');
    expect(r.credentialsCsv).not.toContain('001');
    expect(db.prepare("SELECT name, status FROM employees WHERE code = '001'").get()).toEqual({ name: '山田 太郎（改姓）', status: 'active' });
  });
});

describe('社員の打刻', () => {
  it('ログイン失敗は区別できない応答。5 回で本人をロックし、正しい PIN でも拒否。ロックは他の社員に影響しない', async () => {
    const { empLogin, anon } = await withClient();
    const a = await anon().post('/api/punch/login', { clientCode: 'ACME', employeeCode: '999', pin: '123456' });
    const b = await anon().post('/api/punch/login', { clientCode: 'ACME', employeeCode: '001', pin: '000000' });
    expect([a.status, b.status]).toEqual([401, 401]);
    expect({ ...a.body.error, requestId: 0 }).toEqual({ ...b.body.error, requestId: 0 });
    for (let i = 0; i < 4; i++) await anon().post('/api/punch/login', { clientCode: 'ACME', employeeCode: '001', pin: '000000' });
    expect((await empLogin('001')).r.status).toBe(429);
    expect((await empLogin('002')).r.status).toBe(200);
    clock = new Date(clock.getTime() + 16 * 60_000);
    expect((await empLogin('001')).r.status).toBe(200);
  });
  it('出勤 → 休憩 → 退勤。順序違反は 409、同じ Idempotency-Key の再送は 1 回だけ記録', async () => {
    const { empLogin, db } = await withClient();
    const { c } = await empLogin('001');
    const punch = (kind: string, key: string) => c.post('/api/punch', { kind }, { 'idempotency-key': key });
    expectApiError(await punch('out', 'k0'), 409, 'invalid_sequence');
    const a = await punch('in', 'k1');
    expect(a.status).toBe(201);
    expect(a.body.allowed).toEqual(['break_start', 'out']);
    const again = await punch('in', 'k1'); // 電波不良での再送
    expect(again.body.id).toBe(a.body.id);
    expectApiError(await punch('in', 'k2'), 409, 'invalid_sequence'); // 出勤中の二重出勤
    clock = new Date(clock.getTime() + 3600_000);
    expect((await punch('break_start', 'k3')).status).toBe(201);
    clock = new Date(clock.getTime() + 3600_000);
    expect((await punch('break_end', 'k4')).status).toBe(201);
    expect((await punch('out', 'k5')).body.allowed).toEqual(['in']);
    expect((db.prepare('SELECT count(*) AS n FROM punches').get() as { n: number }).n).toBe(4);
    expectApiError(await c.post('/api/punch', { kind: 'in' }), 400);
    expect((await c.get('/api/punch/status')).body.punches).toHaveLength(4);
  });
  it('退職した社員は打刻できない', async () => {
    const { empLogin, db } = await withClient();
    const { c } = await empLogin('001');
    db.prepare("UPDATE employees SET status = 'retired' WHERE code = '001'").run();
    expectApiError(await c.post('/api/punch', { kind: 'in' }, { 'idempotency-key': 'z' }), 401);
    expect((await empLogin('001')).r.status).toBe(401);
  });
});

describe('月次集計と CSV', () => {
  async function seeded() {
    const s = await withClient();
    const id = (code: string) => (s.db.prepare('SELECT id FROM employees WHERE code = ?').get(code) as { id: number }).id;
    const add = (code: string, kind: string, jst: string) => s.db.prepare("INSERT INTO punches (employee_id, kind, at, source, created_by) VALUES (?, ?, ?, 'web', 'test')").run(id(code), kind, new Date(`${jst}:00+09:00`).toISOString());
    // 山田: 3/4(月) 9:00-20:00 休憩 12:00-13:00（残業 2h）、3/5 夜勤 22:00-翌 7:00（自動休憩 60 分）、3/6 退勤漏れ
    add('001', 'in', '2030-03-04T09:00'); add('001', 'break_start', '2030-03-04T12:00'); add('001', 'break_end', '2030-03-04T13:00'); add('001', 'out', '2030-03-04T20:00');
    add('001', 'in', '2030-03-05T22:00'); add('001', 'out', '2030-03-06T07:00');
    add('001', 'in', '2030-03-07T09:00');
    add('002', 'in', '2030-03-04T09:00'); add('002', 'out', '2030-03-04T18:00');
    return s;
  }
  it('日別・月次の集計と、打刻漏れの検出', async () => {
    const { admin, cl } = await seeded();
    const r = (await admin.get(`/api/clients/${cl.id}/attendance?month=2030-03`)).body;
    expect(r).toMatchObject({ from: '2030-03-01', to: '2030-03-31', issueCount: 1 });
    const y = r.items.find((x: { code: string }) => x.code === '001');
    expect(y).toMatchObject({ workDays: 2, workMinutes: 600 + 480, nightMinutes: 420, overtimeMinutes: 120, issueDays: 1 });
    expect(r.items.find((x: { code: string }) => x.code === '002')).toMatchObject({ workMinutes: 480, overtimeMinutes: 0 });
    expectApiError(await admin.get(`/api/clients/${cl.id}/attendance?month=2030-13`), 422);
  });
  it('CSV: UTF-8（BOM）・Shift_JIS（BOMなし）・小数時間・日別・数式インジェクション対策', async () => {
    const { admin, cl, token, app, db } = await seeded();
    db.prepare("UPDATE employees SET name = '=HYPERLINK(\"x\")' WHERE code = '002'").run();
    const get = (q: string) => app.fetch(new Request(`http://t/api/clients/${cl.id}/attendance.csv?${q}`, { headers: { authorization: `Bearer ${token}` } }));
    const u8 = new Uint8Array(await (await get('month=2030-03')).arrayBuffer());
    expect([...u8.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM（Excel 用）
    const utf8 = new TextDecoder('utf-8', { ignoreBOM: true }).decode(u8).slice(1);
    expect(utf8.startsWith('社員番号,氏名,出勤日数,総労働時間')).toBe(true);
    expect(utf8).toContain('001,山田 太郎,2,18:00,');
    expect(utf8).toContain("'=HYPERLINK");
    const res = await get('month=2030-03&encoding=sjis&unit=decimal');
    expect(res.headers.get('content-type')).toContain('shift_jis');
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes[0]).not.toBe(0xef);
    const sjis = decodeShiftJis(bytes);
    expect(sjis).toContain('001,山田 太郎,2,18.00,');
    const detail = await (await get('month=2030-03&detail=true')).text();
    expect(detail).toContain('001,山田 太郎,2030-03-05,22:00,07:00,8:00,1:00,7:00,0:00,0:00,');
    void admin;
  });
  it('社員本人は自分の勤怠だけ見られる', async () => {
    const { empLogin } = await seeded();
    const { c } = await empLogin('002');
    const r = (await c.get('/api/me/attendance?month=2030-03')).body;
    expect(r.summary.workMinutes).toBe(480);
    expect(r.days).toHaveLength(1);
  });
  it('スタッフの打刻修正は理由必須で、取り消しても履歴が残り、集計に反映される', async () => {
    const { admin, cl, db } = await seeded();
    const eid = (db.prepare("SELECT id FROM employees WHERE code = '001'").get() as { id: number }).id;
    expectApiError(await admin.post(`/api/employees/${eid}/punches`, { kind: 'out', at: '2030-03-07T18:00' }), 422);
    expect((await admin.post(`/api/employees/${eid}/punches`, { kind: 'out', at: '2030-03-07T18:00', note: '本人申告（退勤打刻漏れ）' })).status).toBe(201);
    expectApiError(await admin.post(`/api/employees/${eid}/punches`, { kind: 'out', at: '2031-01-01T18:00', note: '未来' }), 422);
    const r = (await admin.get(`/api/clients/${cl.id}/attendance?month=2030-03`)).body;
    expect(r.issueCount).toBe(0);
    expect(r.items.find((x: { code: string }) => x.code === '001').workMinutes).toBe(600 + 480 + 480);
    const bad = (db.prepare("SELECT id FROM punches WHERE source = 'staff'").get() as { id: number }).id;
    expect((await admin.request('DELETE', `/api/punches/${bad}`, { reason: '誤登録' })).status).toBe(204);
    expect((await admin.get(`/api/clients/${cl.id}/attendance?month=2030-03`)).body.issueCount).toBe(1);
    const log = (await admin.get('/api/audit-log?table=punches')).body.items;
    expect(log.filter((l: { actor: string }) => /^user:\d+$/.test(l.actor)).length).toBeGreaterThanOrEqual(2);
  });
  it('20日締めの期間と、週40時間の判定が月をまたいでも正しい', async () => {
    const s = await withClient();
    await s.admin.patch(`/api/clients/${s.cl.id}`, { closingDay: 20 }, { 'if-match': '1' });
    const id = (s.db.prepare("SELECT id FROM employees WHERE code = '001'").get() as { id: number }).id;
    // 2/26(火)〜3/2(土): 8 時間 × 5 日 = 40h、3/4(月) は月の期間に含まれる
    for (const d of ['2030-02-26', '2030-02-27', '2030-02-28', '2030-03-01', '2030-03-02']) {
      s.db.prepare("INSERT INTO punches (employee_id, kind, at, source, created_by) VALUES (?, 'in', ?, 'web', 't'), (?, 'out', ?, 'web', 't')").run(id, new Date(`${d}T09:00:00+09:00`).toISOString(), id, new Date(`${d}T18:00:00+09:00`).toISOString());
    }
    const r = (await s.admin.get(`/api/clients/${s.cl.id}/attendance?month=2030-03`)).body;
    expect(r.from).toBe('2030-02-21');
    expect(r.to).toBe('2030-03-20');
    expect(r.items.find((x: { code: string }) => x.code === '001')).toMatchObject({ workDays: 5, workMinutes: 2400, overtimeMinutes: 0 });
  });
});

describe('書類の配布（誤送信防止）', () => {
  const pdf = (name: string, body = 'x') => new File([new TextEncoder().encode(`%PDF-1.4\n${body}`)], name, { type: 'application/pdf' });
  const upload = async (app: { fetch(r: Request): Promise<Response> }, token: string, employeeId: number, file: File) => {
    const f = new FormData(); f.set('employeeId', String(employeeId)); f.set('file', file);
    const r = await app.fetch(new Request('http://t/api/documents', { method: 'POST', body: f, headers: { authorization: `Bearer ${token}` } }));
    return { status: r.status, body: await r.json() };
  };
  it('宛先とファイル名の不一致・PDF 以外・拡張子偽装を拒否', async () => {
    const { app, db } = await withClient();
    const t1 = await withToken(app, 'op1@example.com');
    const e1 = (db.prepare("SELECT id FROM employees WHERE code = '001'").get() as { id: number }).id;
    expect((await upload(app, t1, e1, pdf('ACME_002_203003.pdf'))).body.error.code).toBe('recipient_mismatch');
    expect((await upload(app, t1, e1, pdf('明細.pdf'))).body.error.code).toBe('filename_format');
    expect((await upload(app, t1, e1, new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0])], 'ACME_001_203003.pdf'))).body.error.code).toBe('invalid_file');
    expect((await upload(app, t1, e1, new File([new Uint8Array(0)], 'ACME_001_203003.pdf'))).body.error.code).toBe('invalid_file');
    expect((await upload(app, t1, 9999, pdf('ACME_001_203003.pdf'))).status).toBe(404);
  });
  it('アップロード → 本人は見えない → 本人承認は不可 → 別スタッフが承認 → 本人だけが取得できる', async () => {
    const { app, db, empLogin, staff } = await withClient();
    const t1 = await withToken(app, 'op1@example.com');
    const e1 = (db.prepare("SELECT id FROM employees WHERE code = '001'").get() as { id: number }).id;
    const up = await upload(app, t1, e1, pdf('ACME_001_203003.pdf', 'payslip'));
    expect(up).toMatchObject({ status: 201, body: { status: 'pending_review', recipient: { employeeCode: '001', name: '山田 太郎' } } });
    expect((await upload(app, t1, e1, pdf('ACME_001_203003.pdf', 'payslip'))).body.error.code).toBe('duplicate_document'); // 同じ内容の二重送信
    const emp1 = (await empLogin('001')).c;
    expect((await emp1.get('/api/me/documents')).body.items).toEqual([]);
    expectApiError(await emp1.get(`/api/me/documents/${up.body.id}/file`), 404);
    const op1 = await staff('op1@example.com');
    expectApiError(await op1.post(`/api/documents/${up.body.id}/approve`, {}), 403, 'self_approval');
    const op2 = await staff('op2@example.com');
    expect((await op2.post(`/api/documents/${up.body.id}/approve`, {})).body.status).toBe('published');
    expectApiError(await op2.post(`/api/documents/${up.body.id}/approve`, {}), 409);
    expect((await emp1.get('/api/me/documents')).body.items).toHaveLength(1);
    const file = await emp1.get(`/api/me/documents/${up.body.id}/file`);
    expect(file.status).toBe(200);
    expect(file.headers.get('content-disposition')).toMatch(/^attachment;/);
    expect(file.headers.get('cache-control')).toBe('no-store');
    expect(String(file.body)).toContain('%PDF-1.4');
    expect(db.prepare('SELECT count(*) AS n FROM document_downloads').get()).toEqual({ n: 1 });
    // 別の社員は同じ ID を指定しても取得できない
    const emp2 = (await empLogin('002')).c;
    expectApiError(await emp2.get(`/api/me/documents/${up.body.id}/file`), 404);
  });
  it('DB の制約でも、承認者がアップロード者と同一の公開を防ぐ', async () => {
    const { app, db } = await withClient();
    const t1 = await withToken(app, 'op1@example.com');
    const e1 = (db.prepare("SELECT id FROM employees WHERE code = '001'").get() as { id: number }).id;
    const up = await upload(app, t1, e1, pdf('ACME_001_203003.pdf'));
    const uploader = (db.prepare('SELECT uploaded_by FROM documents WHERE id = ?').get(up.body.id) as { uploaded_by: number }).uploaded_by;
    expect(() => db.prepare("UPDATE documents SET status = 'published', reviewed_by = ? WHERE id = ?").run(uploader, up.body.id)).toThrow(/CHECK/);
  });
});

describe('外部連携 API', () => {
  it('キー発行（一度だけ表示）→ 取得。顧問先ひも付きキーは他社を読めない。失効で 401', async () => {
    const s = await withClient();
    await s.admin.post('/api/clients', { code: 'BETA', name: 'ベータ工業' });
    const k = (await s.admin.post('/api/api-keys', { name: '給与ソフト', clientCode: 'ACME' })).body;
    expect(k.key).toMatch(/^kh_/);
    const anon = s.anon();
    const get = (q: string, key = k.key) => anon.get(`/api/v1/attendance?${q}`, { authorization: `Bearer ${key}` });
    expect((await get('clientCode=ACME&month=2030-03')).body).toMatchObject({ clientCode: 'ACME', from: '2030-03-01' });
    expectApiError(await get('clientCode=BETA&month=2030-03'), 404);
    expectApiError(await get('clientCode=ACME&month=2030-03', 'kh_wrong'), 401);
    expectApiError(await anon.get('/api/v1/attendance?clientCode=ACME&month=2030-03'), 401);
    expect((await get('clientCode=ACME&month=2030-03&format=csv')).body).toContain('社員番号');
    expect(JSON.stringify((s.db.prepare('SELECT * FROM api_keys').all()))).not.toContain(k.key); // キー本体は保存しない
    const op = await s.staff('op1@example.com');
    expectApiError(await op.post('/api/api-keys', { name: 'x' }), 403);
    await s.admin.delete(`/api/api-keys/${k.id}`);
    expectApiError(await get('clientCode=ACME&month=2030-03'), 401);
  });
});

describe('規模（顧問先の従業員 2,000 人）', () => {
  it('一括登録・1 か月ぶんの打刻の集計・CSV 出力が実用的な時間で終わる', async () => {
    const s = await setup();
    const admin = await s.staff('admin@example.com');
    const cl = (await admin.post('/api/clients', { code: 'BIG', name: '大規模商事' })).body;
    const token = await withToken(s.app, 'admin@example.com');
    const rows = Array.from({ length: 2000 }, (_, i) => `E${String(i + 1).padStart(4, '0')},社員${i + 1}`);
    let t0 = performance.now();
    const imp = await (await importCsv(s.app, token, cl.id, csvOf(rows))).json();
    const tImport = performance.now() - t0;
    expect(imp.created).toBe(2000);
    // 22 営業日 × 出勤・休憩 2 回・退勤 = 5 打刻/日
    const ins = s.db.prepare("INSERT INTO punches (employee_id, kind, at, source, created_by) VALUES (?, ?, ?, 'web', 't')");
    const ids = (s.db.prepare('SELECT id FROM employees').all() as { id: number }[]).map((r) => r.id);
    s.db.exec('BEGIN');
    for (const id of ids) for (let d = 1; d <= 31; d++) {
      const dt = new Date(Date.UTC(2030, 2, d));
      if ([0, 6].includes(dt.getUTCDay())) continue;
      const day = `2030-03-${String(d).padStart(2, '0')}`;
      for (const [k, hm] of [['in', '09:00'], ['break_start', '12:00'], ['break_end', '13:00'], ['out', '18:30']] as const) ins.run(id, k, new Date(`${day}T${hm}:00+09:00`).toISOString());
    }
    s.db.exec('COMMIT');
    t0 = performance.now();
    const r = (await admin.get(`/api/clients/${cl.id}/attendance?month=2030-03`)).body;
    const tSum = performance.now() - t0;
    expect(r.items).toHaveLength(2000);
    expect(r.items[0]).toMatchObject({ workDays: 21, overtimeMinutes: 21 * 30 });
    t0 = performance.now();
    const csv = await (await s.app.fetch(new Request(`http://t/api/clients/${cl.id}/attendance.csv?month=2030-03&detail=true&encoding=sjis`, { headers: { authorization: `Bearer ${token}` } }))).arrayBuffer();
    const tCsv = performance.now() - t0;
    console.log(`2,000人: 登録 ${Math.round(tImport)}ms / 月次集計 ${Math.round(tSum)}ms / 日別CSV(${(csv.byteLength / 1e6).toFixed(1)}MB, SJIS) ${Math.round(tCsv)}ms`);
    expect(tImport).toBeLessThan(10_000);
    expect(tSum).toBeLessThan(5_000);
    expect(tCsv).toBeLessThan(10_000);
  });
});
