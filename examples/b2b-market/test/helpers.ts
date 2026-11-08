import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';
import { normalizeCompanyName, normalizePayerName } from '../src/lib/kana';

export const PW = 'correct horse battery';
export const OP_REG = 'T7000012050002';
/** 時刻を進められる世界。ログインは固定時刻で 1 年有効にして、時間を進めても入り直さなくてよいようにする。 */
export async function world(o: { start?: string } = {}) {
  let t = new Date(o.start ?? '2026-10-05T01:00:00Z');
  const clock = { get: () => t, set: (iso: string) => { t = new Date(iso); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, now: () => t, log: () => {}, rate: { global: 1_000_000 } });
  const org = (kind: string, name: string, extra: { payerKana?: string; credit?: number; bp?: number; payDay?: number; reg?: string; suspended?: boolean } = {}) => {
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO organizations (id, kind, name, name_key, payer_key, invoice_reg_no, credit_limit, pay_day, commission_bp, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, kind, name, normalizeCompanyName(name), extra.payerKana ? normalizePayerName(extra.payerKana) : null, extra.reg ?? null, extra.credit ?? 0, extra.payDay ?? 0, extra.bp ?? 0, extra.suspended ? 'suspended' : 'active');
    return id;
  };
  const user = async (email: string, orgId: string, role: 'admin' | 'member' = 'member') => void built.users.createWithRole(email, await hashPassword(PW), role, orgId);
  const login = async (email: string): Promise<TestClient> => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed: ${r.status} ${JSON.stringify(r.body)}`);
    c.setToken(r.body.accessToken);
    return c;
  };

  const ids = {
    op: org('operator', '株式会社マーケット運営', { reg: OP_REG }),
    brandA: org('brand', '株式会社アルファ食品', { bp: 1000 }),
    brandB: org('brand', 'ベータ工房有限会社', { bp: 500 }),
    r1: org('retailer', '有限会社ヤマダ商店', { credit: 1_000_000, payerKana: 'ヤマダショウテン' }),
    r2: org('retailer', '株式会社サトウ雑貨', { credit: 500_000, payerKana: 'サトウザッカ', payDay: 15 }),
  };
  await user('op@example.com', ids.op, 'admin');
  await user('a1@example.com', ids.brandA); await user('b1@example.com', ids.brandB);
  await user('r1@example.com', ids.r1); await user('r2@example.com', ids.r2);
  const [op, a, b, r1, r2] = await Promise.all(['op', 'a1', 'b1', 'r1', 'r2'].map((n) => login(`${n}@example.com`)));
  const c = { op: op!, a: a!, b: b!, r1: r1!, r2: r2! };

  /** ブランド A の商品を作る。 */
  const product = async (client: TestClient, sku: string, price: number, o: { taxRate?: number; stock?: number; minLot?: number } = {}) =>
    (await client.post('/api/products', { sku, name: `商品${sku}`, price, taxRate: o.taxRate ?? 10, stock: o.stock ?? 100, minLot: o.minLot ?? 1 })).body.id as string;
  let n = 0;
  const order = (client: TestClient, brandId: string, lines: { productId: string; qty: number }[], key = `k${++n}`) => client.post('/api/orders', { brandId, lines }, { 'idempotency-key': key });
  /** 受注 → 承諾 → 出荷 → 納品までを進める(時刻 deliveredAt に納品)。 */
  const deliver = async (client: TestClient, brandClient: TestClient, brandId: string, lines: { productId: string; qty: number }[], deliveredAt?: string) => {
    const placed = await order(client, brandId, lines);
    if (placed.status !== 201) throw new Error(`order failed: ${placed.status} ${JSON.stringify(placed.body)}`);
    const id = placed.body.order.id as string;
    await brandClient.post(`/api/orders/${id}/accept`);
    await brandClient.post(`/api/orders/${id}/ship`, { trackingNo: 'TRK-1' });
    if (deliveredAt) clock.set(deliveredAt);
    const done = await client.post(`/api/orders/${id}/deliver`);
    if (done.status !== 200) throw new Error(`deliver failed: ${done.status} ${JSON.stringify(done.body)}`);
    return id;
  };
  const client = () => createTestClient(built.app);
  return { db, ...built, client, ids, c, clock, org, user, login, product, order, deliver };
}
export type World = Awaited<ReturnType<typeof world>>;
