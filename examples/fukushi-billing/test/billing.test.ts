import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { buildApp } from '../src/app';
import { openDb } from '../src/db';
import { createTestClient, expectApiError, type TestClient } from '../src/lib/apiTestKit';
import { hashPassword } from '../src/lib/passwordHash';
import { decodeShiftJis, encodeShiftJis } from '../src/lib/csv';
import { createPii } from '../src/pii';
import { STYLES, xlsx } from './xlsxBuilder';

const SECRET = 'test-secret-test-secret-test-secret-1234';
const PW = 'correct-horse-battery';
const KEY = randomBytes(32).toString('base64');
let clock = new Date('2030-04-10T03:00:00Z');

type Cell = string | number | null | { date: number };
const col = (i: number) => String.fromCharCode(65 + i);
/** 配列から xlsx を作る（文字列は文字列セル、数値は数値セル、{date} は日付書式のセル）。 */
const sheet = (rows: Cell[][]) => xlsx([{ name: 'S', xml: rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => (c === null ? '' : typeof c === 'string' ? `<c r="${col(x)}${y + 1}" t="inlineStr"><is><t>${c.replace(/&/g, '&amp;')}</t></is></c>` : typeof c === 'number' ? `<c r="${col(x)}${y + 1}"><v>${c}</v></c>` : `<c r="${col(x)}${y + 1}" s="1"><v>${c.date}</v></c>`)).join('')}</row>`).join('') }], { styles: STYLES });

async function setup() {
  const db = openDb(':memory:', 'db');
  clock = new Date('2030-04-10T03:00:00Z');
  const pii = createPii([{ id: 'k1', key: KEY }], 'k1', 'index-secret-index-secret');
  const { app, users } = buildApp({ db, jwtSecret: SECRET, pii, publicDir: '/nonexistent', log: () => undefined, now: () => clock, rate: { global: 100000 } });
  users.createWithRole('admin@example.com', await hashPassword(PW), 'admin');
  users.createWithRole('a@example.com', await hashPassword(PW), 'staff');
  users.createWithRole('b@example.com', await hashPassword(PW), 'staff');
  const login = async (email: string) => { const c = createTestClient(app); const r = await c.post('/api/auth/login', { email, password: PW }); expect(r.status).toBe(200); c.setToken(r.body.accessToken); return { c, token: r.body.accessToken as string }; };
  const upload = async (token: string, path: string, body: Uint8Array | string) => {
    const r = await app.fetch(new Request(`http://t${path}`, { method: 'POST', body: typeof body === 'string' ? body : (body as BodyInit), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream' } }));
    return { status: r.status, body: await r.json() };
  };
  const admin = await login('admin@example.com');
  return { db, app, pii, login, admin, upload };
}
void (undefined as unknown as TestClient);

const CODES_CSV = 'サービスコード,名称,単位数,区分,適用開始日,適用終了日\r\nT00001,サンプル基本,1001,基本,2024-04-01,\r\nT00002,サンプル加算,300,加算,2024-04-01,\r\nT00003,期限切れ,500,基本,2020-04-01,2024-03-31\r\n';
const RECIPIENTS = [
  ['受給者証番号', '氏名', 'フリガナ', '生年月日', '市町村番号', '支給決定開始日', '支給決定終了日', '負担上限月額'],
  ['0123456789', '山田 太郎', 'ヤマダ タロウ', '平成13年4月1日', '131016', '2029-10-01', '2030-09-30', 0],
  [9876543, '佐藤 花子', 'さとう はなこ', { date: 36892 }, '131016', '2029-10-01', '2030-09-30', 0], // 先頭の 0 が Excel で落ちている / 日付セル（2001-01-01）
  ['5555555555', '鈴木 一郎', 'スズキ イチロウ', '令和2年4月1日', '131016', '2029-10-01', '2030-09-30', 0],
] as Cell[][];

async function seeded(o: { copay?: number } = {}) {
  const s = await setup();
  const put = await s.admin.c.request('PUT', '/api/office', { officeNo: '1312345678', name: 'さくら相談支援', unitPriceMilli: 10700, copayPercent: o.copay ?? 0 });
  expect(put.status, JSON.stringify(put.body)).toBe(200);
  expect((await s.upload(s.admin.token, '/api/service-codes/import', encodeShiftJis(CODES_CSV))).body).toEqual({ imported: 3 });
  const imp = await s.upload(s.admin.token, '/api/recipients/import', sheet(RECIPIENTS));
  expect(imp.status, JSON.stringify(imp.body)).toBe(200);
  const id = (cert: string) => (s.db.prepare('SELECT id FROM recipients WHERE cert_idx = ?').get(s.pii.certIdx(cert)) as { id: number }).id;
  return { ...s, id };
}
const rec = (c: TestClient, recipientId: number, serviceDate: string, code: string) => c.post('/api/records', { recipientId, serviceDate, code });
const cleanDraft = async (s: Awaited<ReturnType<typeof seeded>>, u = s.admin) => { await u.c.post('/api/billing/2030-03/run', {}); };
void cleanDraft;

describe('権限', () => {
  it('未認証は 401。自己登録なし。事業所・マスタ・職員追加は管理者のみ', async () => {
    const s = await setup();
    expectApiError(await createTestClient(s.app).get('/api/recipients'), 401);
    const st = await s.login('a@example.com');
    expectApiError(await st.c.request('PUT', '/api/office', {}), 403);
    expectApiError(await st.c.post('/api/users', {}), 403);
    expect((await s.upload(st.token, '/api/service-codes/import', CODES_CSV)).status).toBe(403);
    expectApiError(await st.c.get('/api/access-log'), 403);
  });
});

describe('利用者の個人情報の保護', () => {
  it('DB には平文を保存しない（受給者証番号・氏名・生年月日）。一覧はマスク、詳細は全体を返し閲覧を記録する', async () => {
    const s = await seeded();
    const dump = JSON.stringify(s.db.prepare('SELECT * FROM recipients').all());
    for (const secret of ['0123456789', '山田', 'ヤマダ', '2001-04-01', '9876543', '佐藤']) expect(dump, secret).not.toContain(secret);
    const st = await s.login('a@example.com');
    const list = (await st.c.get('/api/recipients')).body;
    expect(list.total).toBe(3);
    expect(list.items.map((i: { certNo: string }) => i.certNo)).toContain('******6789');
    expect(JSON.stringify(list)).not.toContain('0123456789');
    expect(list.items[0].birthDate).toBeUndefined();
    const d = (await st.c.get(`/api/recipients/${s.id('0123456789')}`)).body;
    expect(d).toMatchObject({ certNo: '0123456789', name: '山田 太郎', birthDate: '2001-04-01', birthWareki: '平成13年4月1日' });
    const log = (await s.admin.c.get('/api/access-log')).body.items;
    expect(log[0]).toMatchObject({ email: 'a@example.com', action: 'view', recipientId: s.id('0123456789') });
  });
  it('受給者証番号は暗号化したまま完全一致で検索できる（全角でも）。フリガナの頭文字で絞り込み', async () => {
    const s = await seeded();
    const st = (await s.login('a@example.com')).c;
    expect((await st.get('/api/recipients?certNo=０１２３４５６７８９')).body.items.map((i: { name: string }) => i.name)).toEqual(['山田 太郎']);
    expect((await st.get('/api/recipients?certNo=0000000000')).body.total).toBe(0);
    expect((await st.get('/api/recipients?initial=さ')).body.items.map((i: { name: string }) => i.name)).toEqual(['佐藤 花子']);
  });
  it('暗号文を別の行へ貼り替えても読めない（500 で、平文は返さない）', async () => {
    const s = await seeded();
    const [a, b] = [s.id('0123456789'), s.id('5555555555')];
    const nb = (s.db.prepare('SELECT name_enc FROM recipients WHERE id = ?').get(b) as { name_enc: string }).name_enc;
    s.db.prepare('UPDATE recipients SET name_enc = ? WHERE id = ?').run(nb, a);
    const r = await (await s.login('a@example.com')).c.get(`/api/recipients/${a}`);
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toMatch(/鈴木|山田/);
  });
  it('手入力の登録: 全角の番号を正規化、10 桁でなければ 422、重複は 409、版が古い更新は 409', async () => {
    const s = await seeded();
    const st = (await s.login('a@example.com')).c;
    const body = { certNo: '１２３４５６７８９０', name: '高橋 次郎', kana: 'たかはし じろう', birthDate: '1990-05-05', municipality: '131016', decisionFrom: '2029-10-01', decisionTo: '2030-09-30' };
    const created = await st.post('/api/recipients', body);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expectApiError(await st.post('/api/recipients', body), 409, 'duplicate_recipient');
    expectApiError(await st.post('/api/recipients', { ...body, certNo: '12345' }), 422);
    expectApiError(await st.post('/api/recipients', { ...body, certNo: '1111111111', decisionTo: '2029-01-01' }), 422);
    expect((await st.patch(`/api/recipients/${created.body.id}`, { status: 'ended', version: 1 })).status).toBe(200);
    expectApiError(await st.patch(`/api/recipients/${created.body.id}`, { status: 'active', version: 1 }), 409, 'version_conflict');
  });
});

describe('Excel / CSV の取り込み', () => {
  it('xlsx: 先頭の 0 が落ちた番号を補って警告、日付セル・和暦の文字列・全角を ISO に、フリガナはカタカナに統一', async () => {
    const s = await setup();
    await s.admin.c.request('PUT', '/api/office', { officeNo: '1312345678', name: 'x', unitPriceMilli: 10700 });
    const dry = await s.upload(s.admin.token, '/api/recipients/import?dryRun=1', sheet(RECIPIENTS));
    expect(dry.body).toMatchObject({ dryRun: true, create: 3, update: 0 });
    expect(dry.body.warnings).toEqual([{ row: 3, message: expect.stringContaining('0009876543') }]);
    expect((s.db.prepare('SELECT count(*) AS n FROM recipients').get() as { n: number }).n).toBe(0); // 検証だけでは登録しない
    const real = await s.upload(s.admin.token, '/api/recipients/import', sheet(RECIPIENTS));
    expect(real.body).toMatchObject({ create: 3, update: 0 });
    const id = (c: string) => (s.db.prepare('SELECT id FROM recipients WHERE cert_idx = ?').get(s.pii.certIdx(c)) as { id: number }).id;
    const d = (await s.admin.c.get(`/api/recipients/${id('0009876543')}`)).body;
    expect(d).toMatchObject({ name: '佐藤 花子', kana: 'サトウハナコ', birthDate: '2001-01-01' });
    expect((await s.admin.c.get(`/api/recipients/${id('5555555555')}`)).body.birthDate).toBe('2020-04-01');
  });
  it('再取り込みは更新（件数を返す）。エラー行があれば行番号つきで 1 行も登録しない', async () => {
    const s = await seeded();
    const again = RECIPIENTS.map((r, i) => (i === 1 ? [...r.slice(0, 1), '山田 太郎（改姓）', ...r.slice(2)] : r));
    expect((await s.upload(s.admin.token, '/api/recipients/import', sheet(again))).body).toMatchObject({ create: 0, update: 3 });
    expect((await s.admin.c.get(`/api/recipients/${s.id('0123456789')}`)).body.name).toBe('山田 太郎（改姓）');
    const bad = [RECIPIENTS[0]!, ['1111111111', '新人', 'シンジン', '2000-01-01', '131016', '2029-10-01', '2030-09-30', 0], ['12345678901', '桁違い', 'ケタチガイ', '2000-01-01', '131016', '2029-10-01', '2030-09-30', 0], ['2222222222', '日付不明', 'ヒヅケフメイ', 'あした', '131016', '2029-10-01', '2030-09-30', 0], ['1111111111', '重複', 'チョウフク', '2000-01-01', '131016', '2029-10-01', '2030-09-30', 0]] as Cell[][];
    const r = await s.upload(s.admin.token, '/api/recipients/import', sheet(bad));
    expect(r.status).toBe(422);
    expect(r.body.error.details.map((d: { row: number }) => d.row)).toEqual([3, 4, 5]);
    expect((s.db.prepare('SELECT count(*) AS n FROM recipients').get() as { n: number }).n).toBe(3);
  });
  it('CSV は文字コードを自動判定（Shift_JIS・BOM 付き UTF-8）。見出しのゆれ（全角・空白）を吸収。空・壊れたファイルは 422', async () => {
    const s = await setup();
    const csv = '受給者証番号, 氏名 ,ﾌﾘｶﾞﾅ,生年月日,市町村番号,支給開始日,支給終了日\r\n';
    const row = '0123456789,山田 太郎,ヤマダ タロウ,令和元年5月1日,131016,2029/10/1,2030/9/30\r\n';
    const sjis = await s.upload(s.admin.token, '/api/recipients/import?dryRun=1', encodeShiftJis(csv + row));
    expect(sjis.body).toMatchObject({ create: 1 });
    const utf8 = await s.upload(s.admin.token, '/api/recipients/import?dryRun=1', new TextEncoder().encode('﻿' + csv + row));
    expect(utf8.body).toMatchObject({ create: 1 });
    expect((await s.upload(s.admin.token, '/api/recipients/import', '')).status).toBe(422);
    expect((await s.upload(s.admin.token, '/api/recipients/import', new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).body.error.code).toBe('invalid_file');
  });
  it('大きすぎるファイルは読む前に 413', async () => {
    const s = await setup();
    const r = await s.app.fetch(new Request('http://t/api/recipients/import', { method: 'POST', body: 'x', headers: { authorization: `Bearer ${s.admin.token}`, 'content-length': '999999999' } }));
    expect(r.status).toBe(413);
  });
});

describe('月次請求', () => {
  async function withRecords(o: { copay?: number } = {}) {
    const s = await seeded(o);
    const [y, h, sz] = [s.id('0123456789'), s.id('0009876543'), s.id('5555555555')];
    const a = (await s.login('a@example.com')).c;
    await rec(a, y, '2030-03-05', 'T00001'); await rec(a, y, '2030-03-20', 'T00002'); // 基本 1001 + 加算 300
    await rec(a, h, '2030-03-10', 'T00001'); // 基本のみ
    // 鈴木は実績なし → 請求漏れの候補
    return { ...s, a, ids: { y, h, sz } };
  }
  it('費用額は利用者ごとの単位数の合計 × 単価（1 円未満切り捨て）で、行へは按分して合計が一致する', async () => {
    const s = await withRecords();
    const run = await s.a.post('/api/billing/2030-03/run', {});
    expect(run.body).toMatchObject({ recipients: 2, totalYen: Math.floor(1301 * 10.7) + Math.floor(1001 * 10.7), errors: 0, warnings: 1 });
    expect(Math.floor(1301 * 10.7)).toBe(13920);
    const r = (await s.a.get('/api/billing/2030-03')).body;
    expect(r.recipients.find((x: { name: string }) => x.name === '山田 太郎')).toMatchObject({ units: 1301, amountYen: 13920, claimYen: 13920, lines: 2 });
    const lines = s.db.prepare('SELECT amount_yen FROM billing_lines WHERE recipient_id = ? ORDER BY service_date').all(s.ids.y) as { amount_yen: number }[];
    expect(lines.reduce((a, l) => a + l.amount_yen, 0)).toBe(13920);
    expect(r.issues).toEqual([{ recipientId: s.ids.sz, level: 'warning', code: 'no_record', message: expect.stringContaining('請求漏れ'), name: '鈴木 一郎' }]);
  });
  it('利用者負担は min(費用額 × 割合, 上限額)。上限が効く場合も行の合計が合う', async () => {
    const s = await withRecords({ copay: 10 });
    s.db.prepare('UPDATE recipients SET copay_limit_yen = 1000 WHERE id = ?').run(s.ids.y);
    await s.a.post('/api/billing/2030-03/run', {});
    const t = s.db.prepare('SELECT recipient_id AS r, sum(copay_yen) AS c, sum(claim_yen) AS cl, sum(amount_yen) AS a FROM billing_lines GROUP BY recipient_id ORDER BY recipient_id').all() as { r: number; c: number; cl: number; a: number }[];
    const y = t.find((x) => x.r === s.ids.y)!, h = t.find((x) => x.r === s.ids.h)!;
    expect(y).toMatchObject({ c: 1000, a: 13920, cl: 12920 });
    expect(h).toMatchObject({ c: 0, a: 10710, cl: 10710 }); // 負担上限 0 円の利用者は、10% でも負担なし
  });
  it('エラーの検出: マスタにないコード・適用期間外・支給決定期間外・加算だけ・重複（DB 制約を迂回した入力）', async () => {
    const s = await withRecords();
    const a = s.a;
    s.db.prepare("INSERT INTO service_codes (code, name, units, kind, valid_from) VALUES ('T00009', '未来の加算', 100, 'addition', '2031-01-01')").run();
    await rec(a, s.ids.sz, '2030-03-03', 'T00003'); // 期限切れコード
    await rec(a, s.ids.sz, '2030-03-04', 'T00002'); // 加算だけ
    await rec(a, s.ids.h, '2030-03-11', 'T00009'); // 適用開始前
    s.db.prepare('UPDATE recipients SET decision_from = ? WHERE id = ?').run('2030-03-15', s.ids.y); // 支給決定期間の開始が 3/15 → 3/5 の実績は期間外
    s.db.exec("PRAGMA foreign_keys = OFF; INSERT INTO service_records (recipient_id, service_date, code, created_by) VALUES (999, '2030-03-01', 'T00001', 1); PRAGMA foreign_keys = ON;");
    await a.post('/api/billing/2030-03/run', {});
    const issues = (await a.get('/api/billing/2030-03')).body.issues as { level: string; code: string }[];
    expect(issues.filter((i) => i.level === 'error').map((i) => i.code).sort()).toEqual(['addition_without_base', 'addition_without_base', 'code_out_of_period', 'code_out_of_period', 'out_of_decision', 'unknown_recipient']);
    expect(await a.post('/api/billing/2030-03/confirm', {})).toMatchObject({ status: 409 }); // エラーが残っている間は誰も確定できない
    const b = (await s.login('b@example.com')).c;
    expectApiError(await b.post('/api/billing/2030-03/confirm', {}), 409, 'has_errors');
    expectApiError(await a.get('/api/billing/2030-02'), 404);
  });
  it('確定: 計算した本人は不可、別の職員が可。確定後は再計算・実績の取り消し・DB の直接変更ができず、出力できる', async () => {
    const s = await withRecords();
    await s.a.post('/api/billing/2030-03/run', {});
    expectApiError(await s.a.post('/api/billing/2030-03/confirm', {}), 403, 'self_confirm');
    const b = (await s.login('b@example.com')).c;
    expectApiError(await b.get('/api/billing/2030-03/export.csv'), 409, 'not_confirmed');
    expect((await b.post('/api/billing/2030-03/confirm', {})).body.status).toBe('confirmed');
    expectApiError(await b.post('/api/billing/2030-03/run', {}), 409, 'month_confirmed');
    const recId = (s.db.prepare('SELECT id FROM service_records LIMIT 1').get() as { id: number }).id;
    expectApiError(await b.delete(`/api/records/${recId}`), 409, 'month_confirmed');
    expect(() => s.db.prepare("UPDATE billing_runs SET confirmed_by = created_by WHERE month = '2030-03'").run()).toThrow(/CHECK/); // 本人確定は DB でも拒否
  });
  it('CSV 出力は Shift_JIS（BOM なし）で、受給者証番号を復号して出力し、出力を記録する。UTF-8 も選べる', async () => {
    const s = await withRecords();
    await s.a.post('/api/billing/2030-03/run', {});
    const b = await s.login('b@example.com');
    await b.c.post('/api/billing/2030-03/confirm', {});
    const get = (q = '') => s.app.fetch(new Request(`http://t/api/billing/2030-03/export.csv${q}`, { headers: { authorization: `Bearer ${b.token}` } }));
    const res = await get();
    expect(res.headers.get('content-type')).toContain('shift_jis');
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes[0]).not.toBe(0xef);
    const text = decodeShiftJis(bytes);
    expect(text).toContain('事業所番号,請求年月,市町村番号,受給者証番号,フリガナ,サービスコード,提供日,単位数,費用額,利用者負担額,請求額');
    expect(text).toContain('1312345678,203003,131016,0123456789,ヤマダタロウ,T00001,20300305,1001,');
    expect(text.split('\r\n').filter(Boolean)).toHaveLength(1 + 3);
    const u8 = new Uint8Array(await (await get('?encoding=utf8')).arrayBuffer());
    expect([...u8.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 は BOM 付き（Excel 用）
    expect((await s.admin.c.get('/api/access-log')).body.items.filter((l: { action: string }) => l.action === 'export')).toHaveLength(2);
  });
  it('確定の取り消し（管理者のみ・理由つき）→ 実績を直して再計算できる。監査ログに理由が残る', async () => {
    const s = await withRecords();
    await s.a.post('/api/billing/2030-03/run', {});
    const b = (await s.login('b@example.com')).c;
    await b.post('/api/billing/2030-03/confirm', {});
    expectApiError(await b.post('/api/billing/2030-03/reopen', { reason: 'x' }), 403);
    expect((await s.admin.c.post('/api/billing/2030-03/reopen', { reason: '加算の入力漏れ' })).body.status).toBe('draft');
    await rec(s.a, s.ids.sz, '2030-03-12', 'T00001');
    expect((await s.a.post('/api/billing/2030-03/run', {})).body).toMatchObject({ recipients: 3, warnings: 0 });
    const log = (await s.admin.c.get('/api/audit-log')).body.items as { actor: string }[];
    expect(log.some((l) => l.actor.includes('reopen:加算の入力漏れ'))).toBe(true);
  });
  it('実績: 同じ日の同じサービスの二重登録は 409。存在しない利用者・コードは 422。Excel 取り込み（再取り込みは既存をスキップ）', async () => {
    const s = await withRecords();
    expectApiError(await rec(s.a, s.ids.y, '2030-03-05', 'T00001'), 409, 'duplicate_record');
    expectApiError(await rec(s.a, 9999, '2030-03-05', 'T00001'), 422);
    const file = sheet([['受給者証番号', '提供日', 'サービスコード', '備考'], ['5555555555', '2030-03-12', 'T00001', ''], ['0123456789', { date: 47547 }, 'T00001', '再取り込み'], [123456789, '令和12年3月13日', 't00002', '']] as Cell[][]);
    const dry = await s.upload(s.admin.token, '/api/records/import?dryRun=1', file);
    expect(dry.body).toMatchObject({ rows: 3, create: 2, skippedExisting: 1 }); // 2 行目は 3/5 の登録済み（Excel の日付セル 47547 = 2030-03-05）
    expect(dry.body.warnings[0].message).toContain('0123456789');
    const real = await s.upload(s.admin.token, '/api/records/import', file);
    expect(real.status, JSON.stringify(real.body)).toBe(200);
    expect(real.body).toMatchObject({ create: 2, skippedExisting: 1 });
    expect((await s.upload(s.admin.token, '/api/records/import', file)).body).toMatchObject({ create: 0, skippedExisting: 3 });
  });
});

const kanaNum = (n: number) => [...String(n)].map((d) => 'ゼロ,イチ,ニ,サン,ヨン,ゴ,ロク,ナナ,ハチ,キュウ'.split(',')[Number(d)]).join('');
describe('規模（利用者 2,000 人 × 実績 3 件）', () => {
  it('Excel 取り込み・請求計算・出力が実用的な時間で終わる', async () => {
    const s = await setup();
    await s.admin.c.request('PUT', '/api/office', { officeNo: '1312345678', name: 'x', unitPriceMilli: 10700 });
    await s.upload(s.admin.token, '/api/service-codes/import', CODES_CSV);
    const N = 2000;
    const certs = Array.from({ length: N }, (_, i) => String(1000000000 + i));
    const head = RECIPIENTS[0]!;
    const rows: Cell[][] = [head, ...certs.map((c, i) => [c, `利用者${i}`, `リヨウシャ${kanaNum(i)}`, '2000-01-01', '131016', '2029-10-01', '2030-09-30', 0] as Cell[])];
    let t0 = performance.now();
    const imp = await s.upload(s.admin.token, '/api/recipients/import', sheet(rows));
    const tImport = performance.now() - t0;
    expect(imp.body.create).toBe(N);
    const recRows: Cell[][] = [['受給者証番号', '提供日', 'サービスコード'], ...certs.flatMap((c) => [[c, '2030-03-05', 'T00001'], [c, '2030-03-20', 'T00002'], [c, '2030-03-25', 'T00002']] as Cell[][])];
    t0 = performance.now();
    expect((await s.upload(s.admin.token, '/api/records/import', sheet(recRows))).body.create).toBe(N * 3);
    const tRec = performance.now() - t0;
    const a = (await s.login('a@example.com')).c, b = await s.login('b@example.com');
    t0 = performance.now();
    const run = await a.post('/api/billing/2030-03/run', {});
    const tRun = performance.now() - t0;
    expect(run.body).toMatchObject({ recipients: N, errors: 0 });
    await b.c.post('/api/billing/2030-03/confirm', {});
    t0 = performance.now();
    const csv = await (await s.app.fetch(new Request('http://t/api/billing/2030-03/export.csv', { headers: { authorization: `Bearer ${b.token}` } }))).arrayBuffer();
    const tExport = performance.now() - t0;
    console.log(`2,000人: 利用者取込 ${Math.round(tImport)}ms / 実績取込(6,000件) ${Math.round(tRec)}ms / 請求計算 ${Math.round(tRun)}ms / 出力 ${Math.round(tExport)}ms (${(csv.byteLength / 1e6).toFixed(2)}MB)`);
    for (const t of [tImport, tRec, tRun, tExport]) expect(t).toBeLessThan(10_000);
  });
});
