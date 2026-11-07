import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { openDb } from '../src/db';
import { createTestClient, expectApiError } from '../src/lib/apiTestKit';
import { hashPassword } from '../src/lib/passwordHash';
import { parseCsv } from '../src/lib/csv';

const SECRET = 'test-secret-test-secret-test-secret-1234';
function setup() {
  const db = openDb(':memory:', 'db');
  const { app, users } = buildApp({ db, jwtSecret: SECRET, publicDir: '/nonexistent', log: () => undefined, loginRate: 10_000 });
  return { db, app, users, client: createTestClient(app) };
}
async function login(client: ReturnType<typeof createTestClient>, email: string, password: string) {
  const r = await client.post('/api/auth/login', { email, password });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  client.setToken(r.body.accessToken);
}
const PW = 'correct-horse-battery';

describe('認証', () => {
  it('登録 → ログイン → /me。未認証の API は 401', async () => {
    const { client } = setup();
    expectApiError(await client.get('/api/customers'), 401);
    expect((await client.post('/api/auth/register', { email: 'Taro@Example.com', password: PW })).status).toBe(201);
    await login(client, 'taro@example.com', PW);
    const me = await client.get('/api/auth/me');
    expect(me.body.user).toMatchObject({ email: 'taro@example.com', role: 'member' });
    expect((await client.get('/api/customers')).status).toBe(200);
  });
  it('重複登録は 409、弱いパスワードは 422、誤ログインは 401（存在有無を区別しない）', async () => {
    const { client } = setup();
    await client.post('/api/auth/register', { email: 'a@example.com', password: PW });
    expectApiError(await client.post('/api/auth/register', { email: 'A@example.com', password: PW }), 409, 'email_taken');
    expectApiError(await client.post('/api/auth/register', { email: 'b@example.com', password: 'short' }), 422);
    const a = await client.post('/api/auth/login', { email: 'a@example.com', password: 'wrong-password-1' });
    const b = await client.post('/api/auth/login', { email: 'zzz@example.com', password: 'wrong-password-1' });
    expect([a.status, b.status]).toEqual([401, 401]);
    expect({ ...a.body.error, requestId: 0 }).toEqual({ ...b.body.error, requestId: 0 });
  });
});

describe('顧客管理', () => {
  async function member() {
    const s = setup();
    await s.client.post('/api/auth/register', { email: 'm@example.com', password: PW });
    await login(s.client, 'm@example.com', PW);
    return s;
  }
  it('作成・取得・一覧（ページング/並び替え）・更新（楽観ロック）', async () => {
    const { client } = await member();
    const a = (await client.post('/api/customers', { name: '株式会社B', email: 'b@example.com', invoiceRegNumber: 'T7000012050002' })).body;
    await client.post('/api/customers', { name: '株式会社A', email: 'a@example.com' });
    expect(a).toMatchObject({ name: '株式会社B', version: 1, invoiceRegNumber: 'T7000012050002' });
    const list = (await client.get('/api/customers?sort=name&limit=1')).body;
    expect(list).toMatchObject({ total: 2, limit: 1 });
    expect(list.items[0].name).toBe('株式会社A');
    const upd = await client.patch(`/api/customers/${a.id}`, { name: '株式会社B改' }, { 'if-match': '1' });
    expect(upd.body).toMatchObject({ name: '株式会社B改', version: 2, email: 'b@example.com' });
    expectApiError(await client.patch(`/api/customers/${a.id}`, { name: 'x' }, { 'if-match': '1' }), 409, 'version_conflict');
    expect((await client.get(`/api/customers/${a.id}`)).body.version).toBe(2);
  });
  it('入力検証: 不正なメール・登録番号は 422。重複メールは UNIQUE で拒否', async () => {
    const { client } = await member();
    expectApiError(await client.post('/api/customers', { name: 'x', email: 'bad' }), 422);
    expectApiError(await client.post('/api/customers', { name: 'x', email: 'x@example.com', invoiceRegNumber: 'T123' }), 422);
    await client.post('/api/customers', { name: 'x', email: 'dup@example.com' });
    const dup = await client.post('/api/customers', { name: 'y', email: 'dup@example.com' });
    expectApiError(dup, 409, 'email_taken');
  });
  it('削除は管理者のみ。請求書のある顧客は削除できない', async () => {
    const { client, db, users } = await member();
    const c = (await client.post('/api/customers', { name: 'x', email: 'x@example.com' })).body;
    expectApiError(await client.delete(`/api/customers/${c.id}`), 403, 'forbidden');
    users.createWithRole('admin@example.com', await hashPassword(PW), 'admin');
    await login(client, 'admin@example.com', PW);
    await client.post('/api/invoices', { customerId: Number(c.id), lines: [{ description: 'a', quantity: 1, unitMinor: 1000, taxRate: '10' }] });
    const del = await client.delete(`/api/customers/${c.id}`);
    expectApiError(del, 409, 'customer_in_use');
    const c2 = (await client.post('/api/customers', { name: 'y', email: 'y@example.com' })).body;
    expect((await client.delete(`/api/customers/${c2.id}`)).status).toBe(204);
    expect(db.prepare('SELECT count(*) AS n FROM customers').get()).toEqual({ n: 1 });
  });
});

describe('請求書', () => {
  async function ready() {
    const s = setup();
    await s.client.post('/api/auth/register', { email: 'm@example.com', password: PW });
    await login(s.client, 'm@example.com', PW);
    const c = (await s.client.post('/api/customers', { name: '株式会社サンプル', email: 'c@example.com' })).body;
    return { ...s, customerId: Number(c.id) };
  }
  it('税率別の集計・連番・支払期日（翌月末が休日なら翌営業日）', async () => {
    const { client, customerId } = await ready();
    const r = await client.post('/api/invoices', { customerId, issuedAt: '2026-04-10', lines: [{ description: 'A', quantity: 1, unitMinor: 1980, taxRate: '10' }, { description: 'B', quantity: 1, unitMinor: 3333, taxRate: '10' }, { description: '書籍', quantity: 1, unitMinor: 1200, taxRate: '8' }] });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ number: 'INV-2026-0001', subtotal: 6513, tax: 627, total: 7140, dueDate: '2026-06-01' }); // 翌月末 5/31 は日曜 → 翌営業日 6/1(月)
    const dec = await client.post('/api/invoices', { customerId, issuedAt: '2026-11-10', lines: [{ description: 'D', quantity: 1, unitMinor: 100, taxRate: '10' }] });
    expect(dec.body.dueDate).toBe('2027-01-04'); // 翌月末 12/31 は銀行休業日 → 年始明けの営業日
    const second = await client.post('/api/invoices', { customerId, issuedAt: '2026-04-20', lines: [{ description: 'C', quantity: 2, unitMinor: 500, taxRate: '10' }] });
    expect(second.body).toMatchObject({ number: 'INV-2026-0003', total: 1100 });
  });
});

describe('請求書の検証と CSV 出力', () => {
  async function ready() {
    const s = setup();
    await s.client.post('/api/auth/register', { email: 'm@example.com', password: PW });
    await login(s.client, 'm@example.com', PW);
    const c = (await s.client.post('/api/customers', { name: '=cmd|calc', email: 'c@example.com' })).body;
    return { ...s, customerId: Number(c.id) };
  }
  it('存在しない顧客・不正な明細・税率は 422', async () => {
    const { client, customerId } = await ready();
    const line = { description: 'a', quantity: 1, unitMinor: 100, taxRate: '10' };
    expectApiError(await client.post('/api/invoices', { customerId: 999, lines: [line] }), 422);
    expectApiError(await client.post('/api/invoices', { customerId, lines: [] }), 422);
    expectApiError(await client.post('/api/invoices', { customerId, lines: [{ ...line, taxRate: '5' }] }), 422);
    expectApiError(await client.post('/api/invoices', { customerId, lines: [{ ...line, quantity: 0 }] }), 422);
    expectApiError(await client.post('/api/invoices', { customerId, lines: [line], issuedAt: 'tomorrow' }), 422);
  });
  it('CSV: BOM・ヘッダー・数式インジェクション対策・月の絞り込み・要認証', async () => {
    const { client, customerId } = await ready();
    await client.post('/api/invoices', { customerId, issuedAt: '2026-04-10', lines: [{ description: 'a', quantity: 1, unitMinor: 1980, taxRate: '10' }] });
    await client.post('/api/invoices', { customerId, issuedAt: '2026-05-10', lines: [{ description: 'b', quantity: 1, unitMinor: 1000, taxRate: '8' }] });
    const all = await client.get('/api/invoices/export.csv');
    expect(all.headers.get('content-type')).toContain('text/csv');
    expect(all.headers.get('content-disposition')).toContain('invoices.csv');
    // Response#text() は UTF-8 の BOM を取り除くため、バイト列で BOM（EF BB BF）を確認する
    expect([...new Uint8Array(await all.raw.clone().arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const rows = parseCsv(all.body as string);
    expect(rows[0]).toEqual(['請求番号', '顧客名', '発行日', '支払期日', '小計', '消費税', '合計']);
    expect(rows).toHaveLength(3);
    expect(rows[1]![1]).toBe("'=cmd|calc"); // 数式として解釈されない
    expect(parseCsv((await client.get('/api/invoices/export.csv?month=2026-04')).body as string)).toHaveLength(2);
    expectApiError(await client.get('/api/invoices/export.csv?month=2026-4'), 422);
    client.setToken(null);
    expectApiError(await client.get('/api/invoices/export.csv'), 401);
  });
});

describe('発行日の扱い（日本時間）', () => {
  it('日本時間の元日の朝（UTC では大晦日）に発行した請求は、新年の番号・発行日になる', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T16:00:00Z')); // JST 2027-01-01 01:00
    try {
      const { client } = setup();
      await client.post('/api/auth/register', { email: 'm@example.com', password: PW });
      await login(client, 'm@example.com', PW);
      const c = (await client.post('/api/customers', { name: '株式会社A', email: 'a@example.com' })).body;
      const inv = await client.post('/api/invoices', { customerId: Number(c.id), lines: [{ description: 'x', quantity: 1, unitMinor: 1000, taxRate: '10' }] });
      expect(inv.status, JSON.stringify(inv.body)).toBe(201);
      expect(inv.body).toMatchObject({ number: 'INV-2027-0001', issuedAt: '2027-01-01' });
      expectApiError(await client.post('/api/invoices', { customerId: Number(c.id), issuedAt: '2027-02-30', lines: [{ description: 'x', quantity: 1, unitMinor: 1, taxRate: '10' }] }), 422);
    } finally {
      vi.useRealTimers();
    }
  });
});
