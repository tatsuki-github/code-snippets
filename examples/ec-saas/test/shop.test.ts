import { describe, expect, it } from 'vitest';
import { ORIGIN_A, WHSEC, sign, stripeEvent, world, type World } from './helpers';

/** アプリの時計(テストで進められる)の時刻で署名する。署名の有効時間の検査が、時計の違いで誤って働かないように。 */
const signAt = (w: World, body: string, secret = WHSEC, offsetSec = 0) => sign(body, secret, Math.floor(w.clock.get().getTime() / 1000) + offsetSec);
import { expectApiError } from '../src/lib/apiTestKit';
import { verifyWebhookSignature } from '../src/lib/webhookDelivery';

const ready = async (o: Parameters<typeof world>[0] = {}) => { const w = await world(o); await w.seed(w.a); return w; };
const orderOf = (w: World, id: string) => w.db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as { status: string; stock?: number; paid_at: string | null; payment_intent: string | null };
const placed = async (w: World, body: object = {}, shop = w.A) => { const r = await w.checkout(shop, body); if (r.status !== 201) throw new Error(`checkout ${r.status} ${JSON.stringify(r.body)}`); return r.body.order as { id: string; number: string; total: number }; };
const events = (w: World, type?: string) => (w.db.prepare(`SELECT event_type AS t FROM webhook_deliveries ${type ? 'WHERE event_type = ?' : ''}`).all(...(type ? [type] : [])) as { t: string }[]).map((x) => x.t);

describe('ストアフロント', () => {
  it('商品一覧は公開。在庫の有無だけを返し、数は出さない。無効な公開キーは 404', async () => {
    const w = await ready();
    const r = await w.client().get(`/store/${w.A.publicKey}/products`);
    expect(r.status).toBe(200);
    expect(r.body.products).toHaveLength(3);
    expect(r.body.products[0]).toMatchObject({ sku: 'COF-1', price: 1080, taxRate: 8, inStock: 1 });
    expect(JSON.stringify(r.body)).not.toMatch(/"stock"/);
    expect((await w.client().get(`/store/${w.B.publicKey}/products`)).body.products).toEqual([]); // 他店の商品は出ない
    expectApiError(await w.client().get('/store/pk_unknown/products'), 404);
    await w.a.patch(`/api/variants/${(w.db.prepare("SELECT id FROM variants WHERE sku = 'COF-2'").get() as { id: string }).id}`, { stock: 0 });
    expect((await w.client().get(`/store/${w.A.publicKey}/products`)).body.products.find((p: { sku: string }) => p.sku === 'COF-2').inStock).toBe(0);
  });
  it('CORS: 店舗ごとに許可したオリジンだけ。他店のオリジン・管理 API は許可しない', async () => {
    const w = await ready();
    const get = (path: string, origin: string) => w.client().request('GET', path, undefined, { origin });
    expect((await get(`/store/${w.A.publicKey}/products`, ORIGIN_A)).headers.get('access-control-allow-origin')).toBe(ORIGIN_A);
    expect((await get(`/store/${w.A.publicKey}/products`, 'https://beta.example.com')).headers.get('access-control-allow-origin')).toBeNull(); // B 店のオリジンで A 店の API は使えない
    expect((await get(`/store/${w.A.publicKey}/products`, 'https://evil.example')).headers.get('access-control-allow-origin')).toBeNull();
    expect((await get('/api/layers', ORIGIN_A)).headers.get('access-control-allow-origin')).toBeNull();
    const pre = (origin: string) => w.client().request('OPTIONS', `/store/${w.A.publicKey}/checkout`, undefined, { origin, 'access-control-request-method': 'POST' });
    expect((await pre(ORIGIN_A)).status).toBe(204);
    expect((await pre('https://evil.example')).status).toBe(403);
    expect((await pre(ORIGIN_A)).headers.get('access-control-allow-headers')).toContain('idempotency-key');
  });
  it('見積もりは在庫もクーポンも動かさない', async () => {
    const w = await ready();
    await w.a.post('/api/coupons', { code: 'save10', kind: 'percent', value: 10, maxUses: 1 });
    const q = await w.client().post(`/store/${w.A.publicKey}/quote`, { items: [{ sku: 'MUG-1', qty: 2 }, { sku: 'COF-1', qty: 1 }], couponCode: 'SAVE10', prefecture: '沖縄県' });
    expect(q.body.quote).toMatchObject({ subtotal: 5480, discount: 548, shipping: 1400, total: 6332 });
    expect(w.stock('MUG-1')).toBe(10);
    expect((w.db.prepare('SELECT used FROM coupons').get() as { used: number }).used).toBe(0);
  });
});

describe('チェックアウト', () => {
  it('注文を作り、在庫を引き当て、決済セッション(期限 35 分)を用意する', async () => {
    const w = await ready();
    const r = await w.checkout(w.A, { items: [{ sku: 'MUG-1', qty: 2 }, { sku: 'COF-1', qty: 1 }] });
    expect(r.status).toBe(201);
    const o = r.body.order;
    expect(o).toMatchObject({ number: 'MOKA-202611-0001', status: 'pending_payment', subtotal: 5480, shipping: 0, total: 5480 });
    expect(r.body.checkoutUrl).toBe('https://checkout.stripe.example/MOKA-202611-0001');
    expect([w.stock('MUG-1'), w.stock('COF-1')]).toEqual([8, 99]);
    const call = w.pay.calls.checkout[0]!;
    expect([call.amount, call.email, call.expiresAtSec]).toEqual([5480, 'taro@example.com', Math.floor(new Date('2026-11-09T01:35:00Z').getTime() / 1000)]);
    expect(call.idempotencyKey).toBe(`checkout-${o.id}`);
    expect(events(w)).toEqual([]); // 宛先が無ければ通知は積まない
    expect((await w.checkout(w.A)).body.order.number).toBe('MOKA-202611-0002');
    expect((await w.checkout(w.B, { items: [{ sku: 'MUG-1', qty: 1 }], successUrl: 'https://beta.example.com/ok', cancelUrl: 'https://beta.example.com/ng' })).status).toBe(404); // B 店には A 店の商品が無い
  });
  it('入力の検証: 連絡先・住所・数量・重複・在庫・存在しない商品', async () => {
    const w = await ready();
    const bad = async (body: object, status = 422) => expectApiError(await w.checkout(w.A, body), status);
    await bad({ customer: w.customer({ email: 'not-an-email' }) });
    await bad({ customer: w.customer({ phone: '12345' }) });
    await bad({ customer: w.customer({ postalCode: '123' }) });
    await bad({ customer: w.customer({ prefecture: 'ファンタジー県' }) });
    await bad({ customer: w.customer({ name: '  ' }) });
    await bad({ items: [{ sku: 'MUG-1', qty: 0 }] });
    await bad({ items: [{ sku: 'MUG-1', qty: 100 }] });
    await bad({ items: [] });
    await bad({ items: [{ sku: 'MUG-1', qty: 1 }, { sku: 'MUG-1', qty: 1 }] });
    await bad({ items: [{ sku: 'NOPE', qty: 1 }] }, 404);
    await bad({ items: [{ sku: 'COF-2', qty: 6 }] }, 409);
    expect(w.stock('COF-2')).toBe(5);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM orders').get() as { n: number }).n).toBe(0);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM sequences').get() as { n: number }).n).toBe(0); // 失敗した注文は番号も使わない
  });
  it('全角の電話番号・郵便番号・都道府県の表記ゆれを受け付けて正規化する', async () => {
    const w = await ready();
    const r = await w.checkout(w.A, { customer: w.customer({ phone: '０９０－１２３４－５６７８', postalCode: '８６０－０００１', prefecture: '熊本県' }) });
    expect(r.status).toBe(201);
    expect(w.db.prepare('SELECT phone, postal_code AS p FROM orders').get()).toEqual({ phone: '09012345678', p: '8600001' });
  });
  it('戻り先 URL は店舗が登録したオリジンに限る(オープンリダイレクト防止)', async () => {
    const w = await ready();
    for (const body of [{ successUrl: 'https://evil.example/ok' }, { cancelUrl: 'https://moka.example.com.evil.example/x' }, { successUrl: 'javascript:alert(1)' }, { successUrl: 'not a url' }, { cancelUrl: 'https://beta.example.com/x' }]) {
      expectApiError(await w.checkout(w.A, body), 422);
    }
    expect(w.pay.calls.checkout).toHaveLength(0);
  });
  it('Idempotency-Key: 再送しても注文は 1 件・在庫は 1 回だけ。内容違いは拒否。別のメールのキーとは別扱い', async () => {
    const w = await ready();
    const key = 'retry-key-0000000001';
    const first = await w.checkout(w.A, {}, key);
    const again = await w.checkout(w.A, {}, key);
    expect(again.body.order.id).toBe(first.body.order.id);
    expect(again.body.checkoutUrl).toBe(first.body.checkoutUrl);
    expect(again.headers.get('idempotent-replayed')).toBe('true');
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM orders').get() as { n: number }).n).toBe(1);
    expect(w.stock('MUG-1')).toBe(9);
    expect(w.pay.calls.checkout).toHaveLength(1); // 決済セッションも 1 つ
    expectApiError(await w.checkout(w.A, { items: [{ sku: 'MUG-1', qty: 2 }] }, key), 422, 'idempotency_conflict');
    const other = await w.checkout(w.A, { customer: w.customer({ email: 'hanako@example.com' }) }, key);
    expect(other.body.order.id).not.toBe(first.body.order.id); // 他人が同じキーを使っても結果は受け取れない
    expectApiError(await w.client().post(`/store/${w.A.publicKey}/checkout`, { items: [{ sku: 'MUG-1', qty: 1 }], customer: w.customer(), successUrl: `${ORIGIN_A}/a`, cancelUrl: `${ORIGIN_A}/b` }), 422);
    expectApiError(await w.checkout(w.A, {}, 'short'), 422);
  });
  it('決済セッションの作成に失敗したら注文を取り消し、在庫とクーポンを戻して 502', async () => {
    const w = await ready();
    await w.a.post('/api/coupons', { code: 'ONCE', kind: 'fixed', value: 100, maxUses: 1 });
    w.pay.state.failCheckout = true;
    expectApiError(await w.checkout(w.A, { couponCode: 'once' }), 502, 'payment_failed');
    expect(w.stock('MUG-1')).toBe(10);
    expect((w.db.prepare('SELECT used FROM coupons').get() as { used: number }).used).toBe(0);
    expect((w.db.prepare('SELECT status FROM orders').get() as { status: string }).status).toBe('cancelled');
    w.pay.state.failCheckout = false;
    expect((await w.checkout(w.A, { couponCode: 'ONCE' })).status).toBe(201); // クーポンは使える状態に戻っている
  });
  it('最後の在庫を同時に取り合っても、片方だけ成功し在庫は負にならない', async () => {
    const w = await ready();
    const rs = await Promise.all([w.checkout(w.A, { items: [{ sku: 'COF-2', qty: 3 }], customer: w.customer({ email: 'a@example.com' }) }), w.checkout(w.A, { items: [{ sku: 'COF-2', qty: 3 }], customer: w.customer({ email: 'b@example.com' }) })]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(w.stock('COF-2')).toBe(2);
  });
});

describe('クーポン', () => {
  const mk = async (w: World, body: object) => (await w.a.post('/api/coupons', { code: 'SAVE', kind: 'percent', value: 10, ...body })).status;
  it('率・定額・最低購入額が反映され、大文字小文字や全角を区別しない', async () => {
    const w = await ready();
    await mk(w, { code: 'SAVE', minSubtotal: 2000 });
    const o = await w.checkout(w.A, { couponCode: ' ｓａｖｅ ', items: [{ sku: 'MUG-1', qty: 1 }, { sku: 'COF-1', qty: 1 }] }); // 3,280 円
    expect(o.body.order).toMatchObject({ discount: 328, total: 2952 + 600 });
    const lines = w.db.prepare('SELECT sku, amount, discounted FROM order_lines ORDER BY sku').all() as { amount: number; discounted: number }[];
    expect(lines.reduce((s, l) => s + l.amount - l.discounted, 0)).toBe(328);
    expectApiError(await w.checkout(w.A, { couponCode: 'SAVE', customer: w.customer({ email: 'x@example.com' }), items: [{ sku: 'COF-1', qty: 1 }] }), 422, 'coupon_invalid'); // 1,080 円は最低購入額未満
  });
  it('1 人 1 回。回数の上限は同時に使っても超えない。取り消しで戻る', async () => {
    const w = await ready();
    await mk(w, { code: 'ONE', maxUses: 1 });
    const rs = await Promise.all(['a', 'b'].map((n) => w.checkout(w.A, { couponCode: 'ONE', customer: w.customer({ email: `${n}@example.com` }) })));
    expect(rs.map((r) => r.status).sort()).toEqual([201, 422]);
    expect((w.db.prepare('SELECT used FROM coupons').get() as { used: number }).used).toBe(1);
    expect(w.stock('MUG-1')).toBe(9); // 失敗した方の在庫は引き当てたままにしない
    await mk(w, { code: 'EVERYONE' });
    const email = { customer: w.customer({ email: 'taro@example.com' }) };
    expect((await w.checkout(w.A, { couponCode: 'EVERYONE', ...email })).status).toBe(201);
    expectApiError(await w.checkout(w.A, { couponCode: 'everyone', ...email }), 422, 'coupon_invalid');
    expect((await w.checkout(w.A, { couponCode: 'EVERYONE', customer: w.customer({ email: ' TARO@Example.com ' }) })).status).toBe(422); // 表記ゆれでの再利用も不可
    const first = (w.db.prepare("SELECT id FROM orders WHERE coupon_code = 'EVERYONE'").get() as { id: string }).id;
    await w.a.post(`/api/orders/${first}/cancel`);
    expect((await w.checkout(w.A, { couponCode: 'EVERYONE', ...email })).status).toBe(201); // 取り消された注文のクーポンは使い直せる
  });
  it('無効・期限切れ・存在しない・他店のクーポンは同じ応答', async () => {
    const w = await ready();
    await mk(w, { code: 'OLD', expiresAt: '2026-01-01T00:00:00Z' });
    await mk(w, { code: 'OFF' });
    await w.a.patch; // 無効化は将来の API
    w.db.prepare("UPDATE coupons SET active = 0 WHERE code = 'OFF'").run();
    await w.b.post('/api/coupons', { code: 'BONLY', kind: 'fixed', value: 100 });
    const msgs = new Set<string>();
    for (const code of ['OLD', 'OFF', 'NOPE', 'BONLY']) {
      const r = await w.checkout(w.A, { couponCode: code });
      expectApiError(r, 422, 'coupon_invalid');
      msgs.add(r.body.error.message);
    }
    expect(msgs.size).toBe(1);
  });
  it('クーポンの作成: 重複・率の範囲・日付', async () => {
    const w = await ready();
    expect(await mk(w, { code: 'dup' })).toBe(201);
    expect(await mk(w, { code: 'DUP' })).toBe(409);
    expect(await mk(w, { code: 'BIG', value: 101 })).toBe(422);
    expect(await mk(w, { code: 'BADDATE', expiresAt: 'いつか' })).toBe(422);
    expect(await mk(w, { code: 'a b' })).toBe(422);
    expect((await w.a.get('/api/coupons')).body.coupons.map((c: { code: string }) => c.code)).toEqual(['DUP']);
    expect((await w.b.get('/api/coupons')).body.coupons).toEqual([]);
  });
});

describe('決済の通知(Stripe)', () => {
  it('署名を確認して支払い済みにする。再送されても 1 回だけ処理する', async () => {
    const w = await ready();
    const o = await placed(w);
    const r = await w.payOrder(w.A, o);
    expect(r.body).toMatchObject({ handled: true, first: true, result: 'paid' });
    expect(orderOf(w, o.id)).toMatchObject({ status: 'paid', payment_intent: `pi_${o.id}` });
    expect((await w.payOrder(w.A, o)).body).toMatchObject({ first: false, result: 'duplicate' }); // 同じイベント ID
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'orders' AND json_extract(new_values, '$.status') = 'paid' AND action = 'update'").get() as { n: number }).n).toBe(1); // 支払い済みへの変更は 1 回だけ
  });
  it('署名が無い・違う・本文が改ざんされた通知は 400(正しい署名なら通る)', async () => {
    const w = await ready();
    const o = await placed(w);
    const session = (db => (db.prepare('SELECT session_id AS s FROM orders WHERE id = ?').get(o.id) as { s: string }).s)(w.db);
    const body = stripeEvent('evt_x', { id: session, amount_total: o.total, currency: 'jpy', client_reference_id: o.id });
    const post = (b: string, sig: string | null, key = w.A.publicKey) => w.client().request('POST', `/webhooks/stripe/${key}`, JSON.parse(b), sig ? { 'stripe-signature': sig } : {});
    expectApiError(await post(body, null), 400, 'bad_signature');
    expectApiError(await post(body, signAt(w, body, 'whsec_wrong')), 400, 'bad_signature');
    expectApiError(await post(body.replace('jpy', 'usd'), signAt(w, body)), 400, 'bad_signature'); // 署名後に改ざん
    expectApiError(await post(body, signAt(w, body, WHSEC, -301)), 400, 'bad_signature'); // 古い署名(再送攻撃)
    expectApiError(await post(body, 'garbage'), 400, 'bad_signature');
    expectApiError(await post(body, signAt(w, body), 'pk_unknown'), 404);
    expect(orderOf(w, o.id).status).toBe('pending_payment');
    expect((await post(body, signAt(w, body))).body.result).toBe('paid'); // 対照: 正しい署名なら通る(上の拒否が別の理由ではないことの確認)
  });
  it('金額・通貨が違う通知は支払い済みにせず、人が確認する記録を残す', async () => {
    const w = await ready();
    const o = await placed(w);
    const r = await w.payOrder(w.A, o, 'evt_1', { amount_total: 1 });
    expect(r.body.result).toBe('amount_mismatch');
    expect(orderOf(w, o.id).status).toBe('pending_payment');
    expect((await w.a.get('/api/payment-issues')).body.issues[0]).toMatchObject({ orderId: o.id, kind: 'amount_mismatch' });
    expect((await w.payOrder(w.A, o, 'evt_2', { currency: 'usd' })).body.result).toBe('amount_mismatch');
    expect((await w.payOrder(w.A, o, 'evt_3')).body.result).toBe('paid'); // 正しい通知なら支払い済みにできる
  });
  it('他店の注文や存在しない注文への通知は何も変えない。対象外のイベントは無視', async () => {
    const w = await ready();
    const o = await placed(w);
    const wrong = await w.payOrder(w.B, o); // B 店の URL・秘密鍵で A 店の注文を支払い済みにしようとする
    expect(wrong.body.result).toBe('unknown_order');
    expect(orderOf(w, o.id).status).toBe('pending_payment');
    const body = stripeEvent('evt_other', { id: 'x' }, 'customer.created');
    expect((await w.client().request('POST', `/webhooks/stripe/${w.A.publicKey}`, JSON.parse(body), { 'stripe-signature': signAt(w, body) })).body.handled).toBe(false);
  });
  it('期限切れで取り消された後に入金された場合は記録して返金を促す', async () => {
    const w = await ready();
    const o = await placed(w);
    w.clock.advance(36 * 60_000);
    expect(w.shop.expireUnpaid()).toBe(1);
    expect((await w.payOrder(w.A, o)).body.result).toBe('paid_after_cancel');
    expect(orderOf(w, o.id).status).toBe('cancelled');
    expect((await w.a.get('/api/payment-issues')).body.issues[0].kind).toBe('paid_after_cancel');
  });
});

describe('支払い期限', () => {
  it('35 分を過ぎた未払いの注文だけ取り消し、在庫を戻す。支払い済みは残す', async () => {
    const w = await ready();
    const unpaid = await placed(w);
    const paid = await placed(w, { customer: w.customer({ email: 'b@example.com' }) });
    await w.payOrder(w.A, paid);
    w.clock.advance(34 * 60_000);
    expect(w.shop.expireUnpaid()).toBe(0);
    w.clock.advance(2 * 60_000);
    expect(w.shop.expireUnpaid()).toBe(1);
    expect(orderOf(w, unpaid.id).status).toBe('cancelled');
    expect(orderOf(w, paid.id).status).toBe('paid');
    expect(w.stock('MUG-1')).toBe(9);
    expect(w.shop.expireUnpaid()).toBe(0);
  });
});
