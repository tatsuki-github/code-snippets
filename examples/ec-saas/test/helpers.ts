import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';
import type { Payments } from '../src/payments';

export const PW = 'correct horse battery';
export const WHSEC = 'whsec_stripe_test_secret';
export const ORIGIN_A = 'https://moka.example.com';

/** 決済事業者の偽物。呼び出しを記録し、失敗も再現できる。 */
export function fakePayments() {
  const calls = { checkout: [] as Parameters<Payments['createCheckout']>[0][], refund: [] as Parameters<Payments['refund']>[0][] };
  const state = { failCheckout: false, failRefund: false };
  const payments: Payments = {
    async createCheckout(o) {
      calls.checkout.push(o);
      if (state.failCheckout) throw new Error('stripe down');
      return { sessionId: `cs_${calls.checkout.length}_${o.orderNumber}`, url: `https://checkout.stripe.example/${o.orderNumber}` };
    },
    async refund(o) {
      calls.refund.push(o);
      if (state.failRefund) throw new Error('refund failed');
      return { refundId: `re_${calls.refund.length}` };
    },
  };
  return { payments, calls, state };
}
/** Webhook の宛先の偽物。URL ごとに応答を決められる。 */
export function fakeReceiver() {
  type Rec = { url: string; headers: Record<string, string>; body: string };
  const received: Rec[] = [];
  const behavior = new Map<string, number | Error>();
  const fetchImpl = async (url: string, init: { headers: Record<string, string>; body: string }) => {
    received.push({ url, headers: init.headers, body: init.body });
    const b = behavior.get(url) ?? 200;
    if (b instanceof Error) throw b;
    return { status: b, text: async () => 'resp' };
  };
  return { received, behavior, fetchImpl };
}
export const stripeEvent = (id: string, session: Record<string, unknown>, type = 'checkout.session.completed') => JSON.stringify({ id, type, data: { object: session } });
export const sign = (body: string, secret = WHSEC, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

export async function world(o: { start?: string; resolve?: (h: string) => Promise<string[]> } = {}) {
  let t = new Date(o.start ?? '2026-11-09T01:00:00Z');
  const clock = { get: () => t, set: (iso: string) => { t = new Date(iso); }, advance: (ms: number) => { t = new Date(t.getTime() + ms); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const pay = fakePayments();
  const recv = fakeReceiver();
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, payments: pay.payments, now: () => t, log: () => {}, resolve: o.resolve ?? (async () => ['93.184.216.34']), fetchImpl: recv.fetchImpl as never, rate: { global: 1_000_000, checkout: 1_000_000 } });
  const client = () => createTestClient(built.app);
  const login = async (email: string): Promise<TestClient> => {
    const c = client();
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed ${r.status}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const addUser = async (email: string, role: 'admin' | 'member', shopId?: string) => void built.users.createWithRole(email, await hashPassword(PW), role, shopId);
  await addUser('op@example.com', 'admin');
  const op = await login('op@example.com');
  const mkShop = async (code: string, extra: object = {}) => (await op.post('/api/shops', { code, name: `店舗${code}`, allowedOrigins: [`https://${code.toLowerCase()}.example.com`], stripeWebhookSecret: WHSEC, shippingFlat: 600, shippingRemoteExtra: 800, freeShippingOver: 5000, ...extra })).body.shop as { id: string; code: string; publicKey: string };
  const A = await mkShop('MOKA');
  const B = await mkShop('BETA');
  await addUser('a@example.com', 'member', A.id);
  await addUser('b@example.com', 'member', B.id);
  const [a, b] = await Promise.all([login('a@example.com'), login('b@example.com')]);

  const stock = (sku: string, shopId = A.id) => (db.prepare('SELECT stock FROM variants WHERE shop_id = ? AND sku = ?').get(shopId, sku) as { stock: number }).stock;
  const seed = async (client: TestClient) => {
    await client.post('/api/products', { title: 'ドリップコーヒー', variants: [{ sku: 'COF-1', label: '10袋', price: 1080, taxRate: 8, stock: 100 }, { sku: 'COF-2', label: '30袋', price: 2980, taxRate: 8, stock: 5 }] });
    await client.post('/api/products', { title: 'ホーロー マグ', variants: [{ sku: 'MUG-1', price: 2200, taxRate: 10, stock: 10 }] });
  };
  const customer = (o: object = {}) => ({ email: 'taro@example.com', name: '山田 太郎', phone: '090-1234-5678', postalCode: '860-0001', prefecture: '熊本県', address: '熊本市中央区1-1-1', ...o });
  let n = 0;
  const checkout = (shop: { publicKey: string }, body: object = {}, key = `idem-key-${String(++n).padStart(8, '0')}-xxxx`, origin?: string) =>
    client().post(`/store/${shop.publicKey}/checkout`, { items: [{ sku: 'MUG-1', qty: 1 }], customer: customer(), successUrl: `${ORIGIN_A}/thanks`, cancelUrl: `${ORIGIN_A}/cart`, ...body }, { 'idempotency-key': key, ...(origin ? { origin } : {}) });
  /** 決済完了の通知を送って支払い済みにする。 */
  const pay_ = async (shop: { publicKey: string }, order: { id: string; total: number }, eventId = `evt_${order.id}`, extra: object = {}) => {
    const body = stripeEvent(eventId, { id: (db.prepare('SELECT session_id AS s FROM orders WHERE id = ?').get(order.id) as { s: string }).s, amount_total: order.total, currency: 'jpy', payment_intent: `pi_${order.id}`, client_reference_id: order.id, ...extra });
    return client().post(`/webhooks/stripe/${shop.publicKey}`, JSON.parse(body), { 'stripe-signature': sign(body, WHSEC, Math.floor(t.getTime() / 1000)) });
  };
  return { db, ...built, client, login, addUser, op, a, b, A, B, mkShop, stock, seed, customer, checkout, payOrder: pay_, pay, recv, clock };
}
export type World = Awaited<ReturnType<typeof world>>;
