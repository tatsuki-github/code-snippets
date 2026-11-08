import { describe, expect, it } from 'vitest';
import { world, type World } from './helpers';
import { expectApiError } from '../src/lib/apiTestKit';
import { verifyWebhookSignature } from '../src/lib/webhookDelivery';

const URL1 = 'https://erp.shop-a.example.com/hooks/orders';
const ready = async (o: Parameters<typeof world>[0] = {}) => { const w = await world(o); await w.seed(w.a); return w; };
const addEndpoint = async (w: World, url = URL1) => (await w.a.post('/api/webhook-endpoints', { url })).body.endpoint as { id: string; url: string; secret: string };
const rows = (w: World, where = '1=1') => w.db.prepare(`SELECT id, status, attempts, event_type AS type, last_status AS lastStatus, last_error AS lastError, next_attempt_at AS next FROM webhook_deliveries WHERE ${where} ORDER BY created_at, rowid`).all() as { id: string; status: string; attempts: number; type: string; lastStatus: number | null; lastError: string | null; next: number }[];

describe('Webhook の宛先の登録', () => {
  it('https の公開アドレスだけ。秘密鍵は登録時の応答にだけ出る', async () => {
    const w = await ready();
    const e = await addEndpoint(w);
    expect(e.secret).toMatch(/^whsec_/);
    expect(JSON.stringify((await w.a.get('/api/webhook-endpoints')).body)).not.toContain(e.secret);
    for (const url of ['http://erp.example.com/h', 'https://localhost/h', 'https://127.0.0.1/h', 'https://169.254.169.254/latest/meta-data', 'https://10.0.0.5/h', 'https://user:pw@erp.example.com/h', 'https://erp.example.com:8443/h', 'ftp://erp.example.com/h', 'not a url']) {
      expectApiError(await w.a.post('/api/webhook-endpoints', { url }), 422);
    }
  });
  it('公開名でも内部 IP に解決されるなら拒否(DNS を使った内部への誘導)', async () => {
    const w = await ready({ resolve: async (h) => (h.startsWith('internal') ? ['10.1.2.3'] : ['93.184.216.34']) });
    expectApiError(await w.a.post('/api/webhook-endpoints', { url: 'https://internal.example.com/h' }), 422);
    expect((await w.a.post('/api/webhook-endpoints', { url: 'https://public.example.com/h' })).status).toBe(201);
  });
  it('宛先の一覧・無効化は自店のものだけ', async () => {
    const w = await ready();
    const e = await addEndpoint(w);
    expect((await w.b.get('/api/webhook-endpoints')).body.endpoints).toEqual([]);
    expectApiError(await w.b.delete(`/api/webhook-endpoints/${e.id}`), 404);
    expect((await w.a.delete(`/api/webhook-endpoints/${e.id}`)).status).toBe(204);
    expect((await w.a.get('/api/webhook-endpoints')).body.endpoints[0].active).toBe(0);
  });
});

describe('イベントの積み込み(注文の変更と同じトランザクション)', () => {
  it('注文・支払い・出荷のイベントが、有効な宛先ごとに積まれる。他店・無効な宛先には積まれない', async () => {
    const w = await ready();
    const live = await addEndpoint(w);
    const off = await addEndpoint(w, 'https://old.shop-a.example.com/h');
    await w.a.delete(`/api/webhook-endpoints/${off.id}`);
    await w.b.post('/api/webhook-endpoints', { url: 'https://erp.shop-b.example.com/h' });
    const o = (await w.checkout(w.A)).body.order;
    await w.payOrder(w.A, o);
    await w.a.post(`/api/orders/${o.id}/ship`, { trackingNo: 'YM-1' });
    expect(rows(w).map((r) => r.type)).toEqual(['order.created', 'order.paid', 'order.shipped']);
    expect(new Set((w.db.prepare('SELECT endpoint_id AS e FROM webhook_deliveries').all() as { e: string }[]).map((r) => r.e))).toEqual(new Set([live.id]));
    expect((await w.b.get('/api/webhook-deliveries')).body.deliveries).toEqual([]);
  });
  it('注文が失敗(在庫不足など)したら、イベントも積まれない', async () => {
    const w = await ready();
    await addEndpoint(w);
    expectApiError(await w.checkout(w.A, { items: [{ sku: 'COF-2', qty: 6 }] }), 409);
    expect(rows(w)).toEqual([]);
  });
  it('取り消しはイベントに理由が入る', async () => {
    const w = await ready();
    await addEndpoint(w);
    const o = (await w.checkout(w.A)).body.order;
    w.clock.advance(36 * 60_000);
    w.shop.expireUnpaid();
    const payload = JSON.parse((w.db.prepare("SELECT payload FROM webhook_deliveries WHERE event_type = 'order.cancelled'").get() as { payload: string }).payload);
    expect(payload).toMatchObject({ type: 'order.cancelled', data: { id: o.id, status: 'cancelled', reason: 'payment_expired' } });
  });
});

describe('Webhook の配信', () => {
  it('署名つきで送り、成功したら配信済みにする。受け取り側は秘密鍵で検証できる', async () => {
    const w = await ready();
    const e = await addEndpoint(w);
    const o = (await w.checkout(w.A)).body.order;
    expect(await w.shop.deliverDue()).toEqual({ sent: 1, delivered: 1, failed: 0 });
    const got = w.recv.received[0]!;
    expect(got.url).toBe(URL1);
    expect(JSON.parse(got.body)).toMatchObject({ type: 'order.created', data: { id: o.id, number: 'MOKA-202611-0001' } });
    expect(await verifyWebhookSignature(e.secret, got.body, got.headers['x-webhook-signature'], { nowSec: Math.floor(w.clock.get().getTime() / 1000) })).toBe(true);
    expect(await verifyWebhookSignature('whsec_other', got.body, got.headers['x-webhook-signature'], { nowSec: Math.floor(w.clock.get().getTime() / 1000) })).toBe(false);
    expect(got.headers['x-webhook-id']).toMatch(/^evt_/);
    expect(rows(w)[0]).toMatchObject({ status: 'delivered', attempts: 1, lastStatus: 200 });
    expect(await w.shop.deliverDue()).toEqual({ sent: 0, delivered: 0, failed: 0 }); // 配信済みは送らない
  });
  it('一時的な失敗は間隔をあけて再試行し、回復したら配信済みにする', async () => {
    const w = await ready();
    await addEndpoint(w);
    await w.checkout(w.A);
    w.recv.behavior.set(URL1, 503);
    await w.shop.deliverDue();
    const r1 = rows(w)[0]!;
    expect([r1.status, r1.attempts, r1.lastStatus]).toEqual(['pending', 1, 503]);
    expect(r1.next - w.clock.get().getTime()).toBeGreaterThanOrEqual(54_000); // 約 1 分後(±10%)
    expect(r1.next - w.clock.get().getTime()).toBeLessThanOrEqual(66_000);
    expect(await w.shop.deliverDue()).toEqual({ sent: 0, delivered: 0, failed: 0 }); // まだ時間になっていない
    w.recv.behavior.set(URL1, 200);
    w.clock.advance(70_000);
    expect(await w.shop.deliverDue()).toMatchObject({ delivered: 1 });
    expect(rows(w)[0]).toMatchObject({ status: 'delivered', attempts: 2 });
  });
  it('直らない失敗(410 など)・安全でない宛先は再試行せず失敗にする。回数を使い切っても失敗', async () => {
    const w = await ready();
    await addEndpoint(w);
    await w.checkout(w.A);
    w.recv.behavior.set(URL1, 410);
    expect(await w.shop.deliverDue()).toMatchObject({ failed: 1 });
    expect(rows(w)[0]).toMatchObject({ status: 'failed', attempts: 1, lastStatus: 410 });
    // 回数を使い切るまで失敗し続ける宛先
    const w2 = await ready();
    await addEndpoint(w2);
    await w2.checkout(w2.A);
    w2.recv.behavior.set(URL1, new Error('ECONNREFUSED'));
    for (let i = 0; i < 7; i++) { w2.clock.advance(27 * 3600_000); await w2.shop.deliverDue(); }
    expect(rows(w2)[0]).toMatchObject({ status: 'failed', attempts: 7, lastError: 'network' }); // 初回 + 6 回の再試行
    expect(w2.recv.received).toHaveLength(7);
  });
  it('送信直前に宛先が内部 IP を指すようになっていたら送らない(登録後の DNS 変更)', async () => {
    let evil = false;
    const w = await ready({ resolve: async () => (evil ? ['169.254.169.254'] : ['93.184.216.34']) });
    await addEndpoint(w);
    await w.checkout(w.A);
    evil = true;
    expect(await w.shop.deliverDue()).toMatchObject({ failed: 1 });
    expect(rows(w)[0]).toMatchObject({ status: 'failed', lastError: 'unsafe_url' });
    expect(w.recv.received).toHaveLength(0);
  });
  it('宛先を無効にすると未送信は失敗になる', async () => {
    const w = await ready();
    const e = await addEndpoint(w);
    await w.checkout(w.A);
    await w.a.delete(`/api/webhook-endpoints/${e.id}`);
    expect(await w.shop.deliverDue()).toMatchObject({ failed: 1 });
    expect(rows(w)[0]).toMatchObject({ status: 'failed', lastError: 'endpoint_inactive' });
    expect(w.recv.received).toHaveLength(0);
  });
  it('配信ワーカーが同時に動いても同じ配信を二重に送らない(貸し出し)', async () => {
    const w = await ready();
    await addEndpoint(w);
    for (let i = 0; i < 5; i++) await w.checkout(w.A, { customer: w.customer({ email: `u${i}@example.com` }) });
    const rs = await Promise.all([w.shop.deliverDue(), w.shop.deliverDue(), w.shop.deliverDue()]);
    expect(rs.reduce((s, r) => s + r.delivered, 0)).toBe(5);
    expect(w.recv.received).toHaveLength(5);
    expect(new Set(w.recv.received.map((r) => r.headers['x-webhook-id'])).size).toBe(5);
  });
  it('ワーカーが落ちて「貸し出し」のまま残っても、5 分後には再び送られる', async () => {
    const w = await ready();
    await addEndpoint(w);
    await w.checkout(w.A);
    w.db.prepare('UPDATE webhook_deliveries SET next_attempt_at = ?').run(w.clock.get().getTime() + 5 * 60_000); // 貸し出し中(送信前にワーカーが落ちた状態)
    expect(await w.shop.deliverDue()).toMatchObject({ sent: 0 });
    w.clock.advance(5 * 60_000 + 1);
    expect(await w.shop.deliverDue()).toMatchObject({ delivered: 1 });
  });
  it('失敗した配信は管理画面から再送待ちに戻せる(他店のものは不可)', async () => {
    const w = await ready();
    await addEndpoint(w);
    await w.checkout(w.A);
    w.recv.behavior.set(URL1, 400);
    await w.shop.deliverDue();
    const id = rows(w)[0]!.id;
    expect((await w.a.get('/api/webhook-deliveries?status=failed')).body.deliveries).toHaveLength(1);
    expectApiError(await w.b.post(`/api/webhook-deliveries/${id}/retry`), 404);
    expectApiError(await w.a.post(`/api/webhook-deliveries/${crypto.randomUUID()}/retry`), 404);
    w.recv.behavior.set(URL1, 200);
    expect((await w.a.post(`/api/webhook-deliveries/${id}/retry`)).status).toBe(200);
    expectApiError(await w.a.post(`/api/webhook-deliveries/${id}/retry`), 404); // 再送待ちに戻した後は対象外
    expect(await w.shop.deliverDue()).toMatchObject({ delivered: 1 });
    expect((await w.a.get('/api/webhook-deliveries?status=delivered')).body.deliveries).toHaveLength(1);
  });
});
