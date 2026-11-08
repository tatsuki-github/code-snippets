import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { seedRules } from '../src/db';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';
import { encodeShiftJis, stringifyCsv } from '../src/lib/csv';

export const PW = 'correct horse battery';
export type FeedRow = [sku: string, name: string, category: string, price: string | number];
/** 取り込み用の CSV(Shift_JIS、見出しは日本語)。 */
export const csv = (rows: FeedRow[]) => encodeShiftJis(stringifyCsv([['商品コード', '商品名', 'カテゴリ', '仕入価格'], ...rows], { bom: false }));
/** monitor カテゴリの基本セット(20 件)。 */
export const baseRows = (n = 20): FeedRow[] => Array.from({ length: n }, (_, i) => [`M-${String(i + 1).padStart(3, '0')}`, `モニター ${i + 1}`, 'monitor', 20_000 + i * 500]);

export async function world(o: { start?: string } = {}) {
  let t = new Date(o.start ?? '2026-11-09T01:00:00Z');
  const clock = { advance: (ms: number) => { t = new Date(t.getTime() + ms); } };
  const day = 86_400_000;
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  seedRules(db, t);
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, now: () => t, log: () => {} });
  const login = async (email: string): Promise<TestClient> => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed ${r.status}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const users: [string, 'admin' | 'buyer' | 'appraiser' | 'approver'][] = [['admin@x.example.com', 'admin'], ['buyer@x.example.com', 'buyer'], ['app@x.example.com', 'appraiser'], ['ap1@x.example.com', 'approver'], ['ap2@x.example.com', 'approver'], ['app2@x.example.com', 'appraiser']];
  for (const [email, role] of users) built.users.createWithRole(email, await hashPassword(PW), role);
  const [admin, buyer, appraiser, ap1, ap2, appraiser2] = await Promise.all(users.map(([e]) => login(e)));
  const c = { admin: admin!, buyer: buyer!, app: appraiser!, ap1: ap1!, ap2: ap2!, app2: appraiser2! };
  const upload = (rows: FeedRow[] | Uint8Array, supplier = 'acme', client = c.buyer) => client.request('POST', `/api/feeds?supplier=${supplier}`, rows instanceof Uint8Array ? rows : csv(rows), { 'content-type': 'text/csv', 'x-file-name': encodeURIComponent('価格表.csv') });
  /** 取り込み → 承認(警告があれば確認つき)まで進める。 */
  const load = async (rows: FeedRow[], supplier = 'acme') => {
    const up = await upload(rows, supplier);
    if (up.status !== 201) throw new Error(`upload ${up.status} ${JSON.stringify(up.body)}`);
    const id = up.body.feed.id as string;
    const r = await c.ap1.post(`/api/feeds/${id}/approve`, up.body.feed.anomalies.length ? { acknowledge: true, reason: '確認済み' } : {});
    if (r.status !== 200) throw new Error(`approve ${r.status} ${JSON.stringify(r.body)}`);
    return id;
  };
  const quote = async (items: { sku: string; qty?: number; condition?: string; ageMonths?: number }[], tier = 'retail', client = c.app) => {
    const r = await client.post('/api/quotes', { customer: 'ABC商事', tier, items: items.map((i) => ({ qty: 1, condition: 'A', ageMonths: 0, ...i })) });
    return r;
  };
  return { db, ...built, c, clock, day, upload, load, quote };
}
export type World = Awaited<ReturnType<typeof world>>;
