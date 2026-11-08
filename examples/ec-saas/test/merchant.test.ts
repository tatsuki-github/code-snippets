import { describe, expect, it } from 'vitest';
import { PW, world, type World } from './helpers';
import { expectApiError } from '../src/lib/apiTestKit';

const ready = async () => { const w = await world(); await w.seed(w.a); return w; };
const placedPaid = async (w: World, body: object = {}) => {
  const r = await w.checkout(w.A, body);
  const o = r.body.order as { id: string; total: number };
  await w.payOrder(w.A, o);
  return o;
};
const status = (w: World, id: string) => (w.db.prepare('SELECT status FROM orders WHERE id = ?').get(id) as { status: string }).status;

describe('運営の操作と認証', () => {
  it('店舗とユーザーを作れるのは運営だけ。店舗スタッフは自分の店舗にしか属さない', async () => {
    const w = await world();
    expectApiError(await w.a.post('/api/shops', { code: 'NEW', name: 'x' }), 403);
    expectApiError(await w.a.post('/api/users', { email: 'x@example.com', password: PW, shopId: w.A.id }), 403);
    expectApiError(await w.client().get('/api/orders'), 401);
    const dup = await w.op.post('/api/shops', { code: 'MOKA', name: 'dup' });
    expectApiError(dup, 409);
    for (const code of ['moka', 'M', 'TOOLONGCODE', 'A-B', '1AB']) expectApiError(await w.op.post('/api/shops', { code, name: 'x' }), 422);
    expectApiError(await w.op.post('/api/shops', { code: 'OKCODE', name: 'x', allowedOrigins: ['https://x.example.com/path'] }), 422); // オリジンはパスを含めない
    expectApiError(await w.op.post('/api/users', { email: 'x@example.com', password: PW }), 422); // スタッフには店舗が必要
    expectApiError(await w.op.post('/api/users', { email: 'x@example.com', password: PW, shopId: crypto.randomUUID() }), 422);
    expect((await w.op.post('/api/users', { email: 'x@example.com', password: PW, shopId: w.A.id })).status).toBe(201);
    expectApiError(await w.op.post('/api/auth/register', { email: 'z@example.com', password: PW }), 404);
  });
  it('店舗に所属しないユーザーや、停止中の店舗のスタッフは店舗の API を使えない', async () => {
    const w = await world();
    expectApiError(await w.op.get('/api/orders'), 403); // 運営は店舗の中身を見ない
    w.db.prepare("UPDATE shops SET status = 'suspended' WHERE id = ?").run(w.B.id);
    expectApiError(await w.b.get('/api/orders'), 403);
    expectApiError(await w.client().get(`/store/${w.B.publicKey}/products`), 404);
    expect((await w.a.get('/api/orders')).status).toBe(200);
  });
});

describe('店舗ごとのデータ分離', () => {
  it('他店の注文・商品・クーポン・配信は見えず、操作もできない(404)', async () => {
    const w = await ready();
    const o = await placedPaid(w);
    expect((await w.b.get('/api/orders')).body.orders).toEqual([]);
    expect((await w.b.get('/api/products')).body.products).toEqual([]);
    for (const [m, p] of [['get', `/api/orders/${o.id}`], ['post', `/api/orders/${o.id}/ship`], ['post', `/api/orders/${o.id}/refund`], ['post', `/api/orders/${o.id}/cancel`]] as const) {
      expectApiError(await (m === 'get' ? w.b.get(p) : w.b.post(p, { trackingNo: 'X1' })), 404);
    }
    const variantId = (w.db.prepare("SELECT id FROM variants WHERE sku = 'MUG-1'").get() as { id: string }).id;
    expectApiError(await w.b.patch(`/api/variants/${variantId}`, { price: 1 }), 404);
    expect(status(w, o.id)).toBe('paid');
    expect((w.db.prepare("SELECT price FROM variants WHERE sku = 'MUG-1'").get() as { price: number }).price).toBe(2200);
    expect((await w.a.get('/api/orders')).body.orders).toHaveLength(1);
  });
  it('SKU は店舗ごとに独立(別店舗で同じ SKU を使える)。店舗内では重複不可', async () => {
    const w = await ready();
    expect((await w.b.post('/api/products', { title: 'マグ', variants: [{ sku: 'MUG-1', price: 1500 }] })).status).toBe(201);
    expectApiError(await w.a.post('/api/products', { title: '重複', variants: [{ sku: 'MUG-1', price: 1 }] }), 409);
    expect((await w.a.get('/api/products')).body.products.filter((p: { title: string }) => p.title === '重複')).toEqual([]); // 途中までの登録は残らない
    expectApiError(await w.a.post('/api/products', { title: 'x', variants: [{ sku: 'T-9', price: 100, taxRate: 9 }] }), 422);
    expectApiError(await w.a.post('/api/products', { title: 'x', variants: [] }), 422);
  });
});

describe('出荷・取り消し・返金', () => {
  it('支払い済み → 出荷(追跡番号が必要)→ 納品。順序違いは 409', async () => {
    const w = await ready();
    const o = await placedPaid(w);
    expectApiError(await w.a.post(`/api/orders/${o.id}/ship`, {}), 422);
    expectApiError(await w.a.post(`/api/orders/${o.id}/ship`, { trackingNo: 'bad number' }), 422);
    expectApiError(await w.a.post(`/api/orders/${o.id}/deliver`), 409);
    expect((await w.a.post(`/api/orders/${o.id}/ship`, { trackingNo: 'YM-1' })).body.order.status).toBe('shipped');
    expectApiError(await w.a.post(`/api/orders/${o.id}/ship`, { trackingNo: 'YM-2' }), 409);
    expect((await w.a.post(`/api/orders/${o.id}/deliver`)).body.order.status).toBe('delivered');
    expect((await w.a.get(`/api/orders/${o.id}`)).body.order).toMatchObject({ status: 'delivered', trackingNo: 'YM-1', lines: [{ sku: 'MUG-1' }] });
    const h = w.db.prepare("SELECT actor FROM audit_log WHERE table_name = 'orders' AND row_id = ? AND json_extract(new_values, '$.status') = 'shipped'").get(o.id) as { actor: string };
    expect(h.actor).toMatch(/^user:\d+$/); // 誰が出荷したか残る
  });
  it('未払いの注文は取り消せて在庫が戻る。支払い済みは取り消し不可(返金で扱う)', async () => {
    const w = await ready();
    const unpaid = (await w.checkout(w.A)).body.order;
    expect(w.stock('MUG-1')).toBe(9);
    expect((await w.a.post(`/api/orders/${unpaid.id}/cancel`)).body.order.status).toBe('cancelled');
    expect(w.stock('MUG-1')).toBe(10);
    expectApiError(await w.a.post(`/api/orders/${unpaid.id}/cancel`), 409);
    const paid = await placedPaid(w, { customer: w.customer({ email: 'b@example.com' }) });
    expectApiError(await w.a.post(`/api/orders/${paid.id}/cancel`), 409);
  });
  it('返金: 決済事業者への依頼が成功してから状態を変える。出荷前は在庫が戻り、二重返金はしない', async () => {
    const w = await ready();
    const o = await placedPaid(w);
    w.pay.state.failRefund = true;
    expectApiError(await w.a.post(`/api/orders/${o.id}/refund`), 502, 'payment_failed');
    expect(status(w, o.id)).toBe('paid'); // 失敗したら状態は変わらない
    w.pay.state.failRefund = false;
    expect((await w.a.post(`/api/orders/${o.id}/refund`)).body.order.status).toBe('refunded');
    expect(w.pay.calls.refund.at(-1)).toMatchObject({ paymentIntent: `pi_${o.id}`, idempotencyKey: `refund-${o.id}` });
    expect(w.stock('MUG-1')).toBe(10);
    expectApiError(await w.a.post(`/api/orders/${o.id}/refund`), 409);
    expect(w.pay.calls.refund).toHaveLength(2); // 失敗した 1 回 + 成功した 1 回だけ(三度目は依頼しない)
  });
  it('出荷後の返金では在庫を自動で戻さない(現物の返品を確認してから)。未払いの注文は返金できない', async () => {
    const w = await ready();
    const o = await placedPaid(w);
    await w.a.post(`/api/orders/${o.id}/ship`, { trackingNo: 'YM-1' });
    expect((await w.a.post(`/api/orders/${o.id}/refund`)).body.order.status).toBe('refunded');
    expect(w.stock('MUG-1')).toBe(9);
    const unpaid = (await w.checkout(w.A)).body.order;
    expectApiError(await w.a.post(`/api/orders/${unpaid.id}/refund`), 409);
  });
  it('注文の一覧は状態で絞れ、ページングできる', async () => {
    const w = await ready();
    for (let i = 0; i < 3; i++) await placedPaid(w, { customer: w.customer({ email: `u${i}@example.com` }) });
    await w.checkout(w.A, { customer: w.customer({ email: 'unpaid@example.com' }) });
    expect((await w.a.get('/api/orders?status=paid')).body.orders).toHaveLength(3);
    expect((await w.a.get('/api/orders?status=pending_payment')).body.orders).toHaveLength(1);
    expect((await w.a.get('/api/orders?limit=2')).body.orders).toHaveLength(2);
    expect((await w.a.get('/api/orders?limit=2&offset=3')).body.orders).toHaveLength(1);
    expect((await w.a.get('/api/orders?limit=abc&offset=-5')).status).toBe(200);
    expect((await w.a.get("/api/orders?status=x' OR '1'='1")).body.orders).toEqual([]);
  });
});
