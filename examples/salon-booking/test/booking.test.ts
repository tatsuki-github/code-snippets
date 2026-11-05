import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { buildApp } from '../src/app';
import { openDb } from '../src/db';
import { createTestClient, expectApiError } from '../src/lib/apiTestKit';
import { hashPassword } from '../src/lib/passwordHash';
import { totp } from '../src/lib/totp';
import { expireHolds } from '../src/booking';
import { runNotifications } from '../src/notify';

const SECRET = 'test-secret-test-secret-test-secret-1234';
const WH = 'whsec_test';
const LINE = 'line-secret';
// 2030-03-04(月) 09:00 JST の 1 週間前を「現在」にする
let clock = new Date('2030-02-25T00:00:00Z');
const T = { date: '2030-03-04', time: '10:00', startsAt: '2030-03-04T10:00' };

function setup(opts: { stripeFail?: boolean } = {}) {
  const db = openDb(':memory:', 'db');
  const calls: { url: string; body: string }[] = [];
  const lineCalls: { url: string; body: string }[] = [];
  const stripeFetch = async (url: string, init: { body?: string }) => {
    calls.push({ url, body: init.body ?? '' });
    if (opts.stripeFail) return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({ error: { message: 'down' } }) };
    const id = url.includes('/refunds') ? 're_1' : `cs_${calls.length}`;
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id, url: `https://checkout.stripe.com/${id}`, status: 'succeeded' }) };
  };
  const lineFetch = async (url: string, init: { body: string }) => (lineCalls.push({ url, body: init.body }), { ok: true, status: 200, text: async () => '' });
  clock = new Date('2030-02-25T00:00:00Z');
  const { app, users, deps } = buildApp({
    db, jwtSecret: SECRET, publicUrl: 'https://book.example.com', publicDir: '/nonexistent', log: () => undefined, now: () => clock,
    stripe: { apiKey: 'sk_test', webhookSecret: WH, fetchImpl: stripeFetch as never },
    line: { channelSecret: LINE, token: 'line-token', fetchImpl: lineFetch as never }, rate: { global: 100000, publicApi: 100000 },
  });
  db.prepare("INSERT INTO shops (name, open_time, close_time, capacity, closed_weekdays) VALUES ('町田店', '09:00', '18:00', 1, '[0]')").run();
  db.prepare("INSERT INTO menus (name, duration_min, buffer_min, price_yen) VALUES ('整体60分', 60, 10, 6600), ('初回体験', 30, 0, 0)").run();
  return { db, app, users, deps, calls, lineCalls, client: createTestClient(app) };
}
let n = 0;
const body = (o: Record<string, unknown> = {}) => ({ shopId: 1, menuId: 1, startsAt: T.startsAt, name: '山田 太郎', kana: 'やまだ たろう', phone: '090-1234-5678', email: 'taro@example.com', ...o });
const book = (c: ReturnType<typeof createTestClient>, o: Record<string, unknown> = {}, key = `k${++n}`) => c.post('/api/public/bookings', body(o), { 'idempotency-key': key });
const stripeEvent = (type: string, obj: Record<string, unknown>, id = `evt_${++n}`) => {
  const raw = JSON.stringify({ id, type, data: { object: obj } });
  const t = Math.floor(clock.getTime() / 1000);
  return { raw, headers: { 'stripe-signature': `t=${t},v1=${createHmac('sha256', WH).update(`${t}.${raw}`).digest('hex')}` } };
};
const sendStripe = (app: { fetch(r: Request): Promise<Response> }, ev: { raw: string; headers: Record<string, string> }) => app.fetch(new Request('http://t/api/webhooks/stripe', { method: 'POST', body: ev.raw, headers: ev.headers }));
const paid = (code: string, amount = 6600) => ({ client_reference_id: code, payment_status: 'paid', payment_intent: 'pi_1', amount_total: amount, currency: 'jpy' });

describe('空き枠', () => {
  it('定休日は空、営業日は刻みどおり、予約済みの時間（後片付け含む）は除外', async () => {
    const { client } = setup();
    expect((await client.get('/api/public/slots?shopId=1&menuId=1&date=2030-03-03')).body.slots).toEqual([]); // 日曜
    const s = (await client.get(`/api/public/slots?shopId=1&menuId=1&date=${T.date}`)).body.slots;
    expect(s[0].time).toBe('09:00');
    expect(s.at(-1).time).toBe('17:00');
    await book(client);
    const after = (await client.get(`/api/public/slots?shopId=1&menuId=1&date=${T.date}`)).body.slots.map((x: { time: string }) => x.time);
    expect(after).not.toContain('10:00');
    expect(after).not.toContain('09:30'); // 09:30-10:30 は 10:00 の予約と重なる
    expect(after).not.toContain('11:00'); // 10:00-11:10(片付け込み)と重なる
    expect(after).toContain('11:30');
    expect(after).not.toContain('09:00'); // 09:00-10:00 + 片付け 10 分が 10:00 の予約に食い込む
    expect(after).toContain('08:30'.replace('08:30', '17:00'));
  });
  it('存在しない日付は 422', async () => {
    const { client } = setup();
    expectApiError(await client.get('/api/public/slots?shopId=1&menuId=1&date=2030-02-30'), 422);
  });
});

describe('予約と決済', () => {
  it('予約 → 決済ページ → Webhook で確定 → 確認通知がキューに入る。Webhook の再送は無視', async () => {
    const { client, app, db, calls } = setup();
    const r = await book(client);
    expect(r.status).toBe(201);
    expect(r.body.checkoutUrl).toMatch(/checkout\.stripe\.com/);
    expect(calls[0]!.body).toContain('unit_amount%5D=6600'.replace('%5D', '%5D')); // price_data[unit_amount]
    expect(decodeURIComponent(calls[0]!.body)).toContain('line_items[0][price_data][unit_amount]=6600');
    const ev = stripeEvent('checkout.session.completed', paid(r.body.code));
    expect((await sendStripe(app, ev)).status).toBe(200);
    expect((await (await sendStripe(app, ev)).json()).duplicate).toBe(true);
    const b = db.prepare('SELECT status, stripe_payment_intent FROM bookings').get() as { status: string; stripe_payment_intent: string };
    expect(b).toEqual({ status: 'confirmed', stripe_payment_intent: 'pi_1' });
    expect(db.prepare("SELECT kind FROM notifications ORDER BY kind").all()).toEqual([{ kind: 'confirmation' }, { kind: 'reminder' }]);
  });
  it('署名が不正な Webhook は 400', async () => {
    const { app } = setup();
    const ev = stripeEvent('checkout.session.completed', paid('X'));
    expect((await sendStripe(app, { raw: ev.raw, headers: { 'stripe-signature': 't=1,v1=dead' } })).status).toBe(400);
  });
  it('同時に同じ枠を取ると 1 人だけ成功（容量 1）', async () => {
    const { client } = setup();
    const [a, b] = await Promise.all([book(client, { phone: '09011112222' }), book(client, { phone: '09033334444' })]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });
  it('同じ Idempotency-Key の再送は同じ結果、内容違いは 422、キー無しは 400', async () => {
    const { client, db } = setup();
    const a = await book(client, {}, 'same');
    const b = await book(client, {}, 'same');
    expect(b.body.code).toBe(a.body.code);
    expect(db.prepare('SELECT count(*) AS n FROM bookings').get()).toEqual({ n: 1 });
    expectApiError(await book(client, { name: '別人' }, 'same'), 422, 'idempotency_conflict');
    expectApiError(await client.post('/api/public/bookings', body()), 400);
  });
  it('サーバー再起動後の同一予約の再送は DB の一意制約で 409', async () => {
    const { client } = setup();
    await book(client);
    expectApiError(await book(client), 409);
  });
  it('決済ページの作成に失敗したら仮押さえを解放して 502', async () => {
    const { client, db } = setup({ stripeFail: true });
    expectApiError(await book(client), 502);
    expect((db.prepare('SELECT status FROM bookings').get() as { status: string }).status).toBe('cancelled');
    expect((await client.get(`/api/public/slots?shopId=1&menuId=1&date=${T.date}`)).body.slots.map((x: { time: string }) => x.time)).toContain('10:00');
  });
  it('仮押さえ期限が切れると枠が戻り、期限後に別の人が取った枠へ支払いが来たら返金される', async () => {
    const { client, app, db, deps, calls } = setup();
    const a = await book(client, { phone: '09011112222' });
    clock = new Date(clock.getTime() + 31 * 60_000);
    expect(expireHolds(deps)).toBe(1);
    const b = await book(client, { phone: '09033334444' });
    expect(b.status).toBe(201);
    await sendStripe(app, stripeEvent('checkout.session.completed', paid(a.body.code)));
    const row = db.prepare('SELECT status, refund_status, cancelled_reason FROM bookings WHERE code = ?').get(a.body.code) as Record<string, string>;
    expect(row).toEqual({ status: 'cancelled', refund_status: 'refunded', cancelled_reason: 'hold_expired' });
    expect(calls.some((c) => c.url.endsWith('/v1/refunds'))).toBe(true);
  });
  it('金額が一致しない決済は確定せず返金', async () => {
    const { client, app, db } = setup();
    const a = await book(client);
    await sendStripe(app, stripeEvent('checkout.session.completed', paid(a.body.code, 100)));
    expect((db.prepare('SELECT status, cancelled_reason FROM bookings').get() as Record<string, string>)).toEqual({ status: 'cancelled', cancelled_reason: 'amount_mismatch' });
  });
  it('無料メニューは決済なしで即確定', async () => {
    const { client } = setup();
    const r = await book(client, { menuId: 2 });
    expect(r.body).toMatchObject({ status: 'confirmed', checkoutUrl: null });
  });
  it('既存顧客の氏名は公開フォームから上書きされない', async () => {
    const { client, db } = setup();
    await book(client);
    await book(client, { name: '偽名', startsAt: '2030-03-04T14:00' });
    expect((db.prepare('SELECT name FROM customers').all() as { name: string }[])).toEqual([{ name: '山田 太郎' }]);
  });
});

describe('キャンセル', () => {
  async function confirmed() {
    const s = setup();
    const r = await book(s.client);
    await sendStripe(s.app, stripeEvent('checkout.session.completed', paid(r.body.code)));
    return { ...s, code: r.body.code as string, token: new URL(r.body.manageUrl).searchParams.get('token')! };
  }
  it('期限内は本人が全額返金でキャンセル、トークンが無い/違うと 404', async () => {
    const { client, code, token, db } = await confirmed();
    expectApiError(await client.post(`/api/public/bookings/${code}/cancel`, { token: 'x.y.z' }), 404);
    const r = await client.post(`/api/public/bookings/${code}/cancel`, { token });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ status: 'cancelled', refundStatus: 'refunded' });
    expect(db.prepare("SELECT status FROM notifications WHERE kind = 'reminder'").get()).toEqual({ status: 'skipped' });
    expectApiError(await client.post(`/api/public/bookings/${code}/cancel`, { token }), 409);
  });
  it('開始 24 時間前を過ぎると本人はキャンセルできない', async () => {
    const { client, code, token } = await confirmed();
    clock = new Date('2030-03-03T05:00:00Z'); // 前日 14:00 JST、開始まで 20 時間
    expectApiError(await client.post(`/api/public/bookings/${code}/cancel`, { token }), 409, 'cancel_window_closed');
  });
});

describe('通知', () => {
  it('確認は即時、リマインドは前日 18:00 JST。LINE 連携済みなら LINE、失敗は再試行され二重送信しない', async () => {
    const { client, app, db, lineCalls } = setup();
    const r = await book(client);
    await sendStripe(app, stripeEvent('checkout.session.completed', paid(r.body.code)));
    const lineEv = JSON.stringify({ events: [{ type: 'message', webhookEventId: 'w1', replyToken: 'rt', source: { userId: 'U1' }, message: { type: 'text', id: '1', text: `予約番号 ${r.body.code}` } }] });
    const sig = createHmac('sha256', LINE).update(lineEv).digest('base64');
    expect((await app.fetch(new Request('http://t/api/webhooks/line', { method: 'POST', body: lineEv, headers: { 'x-line-signature': sig } }))).status).toBe(200);
    expect(db.prepare('SELECT line_user_id FROM customers').get()).toEqual({ line_user_id: 'U1' });
    const deps = { db, now: () => clock, line: { token: 't', f: (async (u: string, i: { body: string }) => (lineCalls.push({ url: u, body: i.body }), { ok: true, status: 200, text: async () => '' })) as never } };
    expect(await runNotifications(deps)).toMatchObject({ sent: 1 });
    expect(await runNotifications(deps)).toMatchObject({ sent: 0 });
    clock = new Date('2030-03-03T09:00:00Z'); // 前日 18:00 JST
    expect(await runNotifications(deps)).toMatchObject({ sent: 1 });
    expect(lineCalls.filter((c) => c.url.endsWith('/push'))).toHaveLength(2);
    // 失敗 → pending に戻りバックオフ
    db.prepare("INSERT INTO notifications (booking_id, kind, send_at) VALUES (1, 'cancellation', ?)").run(clock.toISOString());
    const bad = { ...deps, line: { token: 't', f: (async () => ({ ok: false, status: 500, text: async () => 'x' })) as never } };
    await runNotifications(bad);
    expect(db.prepare("SELECT status, attempts FROM notifications WHERE kind = 'cancellation'").get()).toEqual({ status: 'pending', attempts: 1 });
  });
});

describe('管理画面', () => {
  async function loginAs(role: 'owner' | 'staff') {
    const s = setup();
    s.users.createWithRole(`${role}@example.com`, await hashPassword('correct-horse-battery'), role);
    const r = await s.client.post('/api/auth/login', { email: `${role}@example.com`, password: 'correct-horse-battery' });
    expect(r.status).toBe(200);
    s.client.setToken(r.body.accessToken);
    return s;
  }
  it('未認証は 401、自己登録は存在しない、公開 API は認証不要', async () => {
    const { client } = setup();
    expectApiError(await client.get('/api/bookings'), 401);
    expect((await client.post('/api/auth/register', { email: 'a@example.com', password: 'correct-horse-battery' })).status).not.toBe(201);
    expect((await client.get('/api/public/catalog')).status).toBe(200);
  });
  it('スタッフはメニュー変更・スタッフ管理・売上が不可、オーナーは可', async () => {
    const st = await loginAs('staff');
    expectApiError(await st.client.post('/api/menus', { name: 'x', durationMin: 30, priceYen: 1000 }), 403);
    expectApiError(await st.client.get('/api/staff'), 403);
    expectApiError(await st.client.get('/api/reports/sales?from=2030-03-01&to=2030-03-31'), 403);
    expect((await st.client.get('/api/bookings')).status).toBe(200);
    const ow = await loginAs('owner');
    expect((await ow.client.post('/api/menus', { name: 'x', durationMin: 30, priceYen: 1000 })).status).toBe(201);
  });
  it('顧客: 電話番号の正規化・重複 409・かな/電話での検索・楽観ロック', async () => {
    const { client } = await loginAs('staff');
    const a = await client.post('/api/customers', { name: '佐藤', kana: 'さとう', phone: '０９０-1111-2222' });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.phone).toBe('09011112222');
    expect(a.body.kana).toBe('サトウ');
    expectApiError(await client.post('/api/customers', { name: '佐藤2', phone: '09011112222' }), 409);
    expectApiError(await client.post('/api/customers', { name: 'x', phone: '123' }), 422);
    expect((await client.get('/api/customers?q=サトウ')).body.total).toBe(1);
    expect((await client.get('/api/customers?q=1111')).body.total).toBe(1);
    expect((await client.get('/api/customers?q=%25')).body.total).toBe(0); // LIKE のワイルドカードは無効化
    expect((await client.patch(`/api/customers/${a.body.id}`, { note: 'メモ' }, { 'if-match': '1' })).status).toBe(200);
    expectApiError(await client.patch(`/api/customers/${a.body.id}`, { note: 'x' }, { 'if-match': '1' }), 409, 'version_conflict');
  });
  it('来店完了 → 売上 CSV（式インジェクション対策）と領収書、監査ログに操作者', async () => {
    const { client, app, db } = await loginAs('owner');
    const r = await book(createTestClient(app), { name: '=cmd|calc' });
    await sendStripe(app, stripeEvent('checkout.session.completed', paid(r.body.code)));
    const id = (db.prepare('SELECT id FROM bookings').get() as { id: number }).id;
    expectApiError(await client.patch(`/api/bookings/${id}/status`, { status: 'completed', version: 3 }), 409, 'too_early');
    clock = new Date('2030-03-04T05:00:00Z');
    client.setToken((await client.post('/api/auth/login', { email: 'owner@example.com', password: 'correct-horse-battery' })).body.accessToken); // 時計を進めたのでトークンも取り直す
    const done = await client.patch(`/api/bookings/${id}/status`, { status: 'completed', version: 3 }); expect(done.body.status, JSON.stringify(done.body)).toBe('completed');
    const sales = (await client.get('/api/reports/sales?from=2030-03-01&to=2030-03-31')).body;
    expect(sales).toMatchObject({ count: 1, total: 6600, tax: 600 });
    expectApiError(await createTestClient(app).get('/api/reports/sales.csv?from=2030-03-01&to=2030-03-31'), 401);
    const res = await client.get('/api/reports/sales.csv?from=2030-03-01&to=2030-03-31');
    expect(res.body).toContain("'=cmd|calc");
    expect((await client.get(`/api/bookings/${id}/receipt`)).body).toMatchObject({ total: 6600, byRate: [{ rate: 10, tax: 600 }] });
    const log = (await client.get('/api/audit-log?table=bookings')).body.items;
    expect(log.some((l: { actor: string }) => /^user:\d+$/.test(l.actor))).toBe(true);
  });
  it('二要素認証: 有効化後はコード必須、同じコードの再利用は不可', async () => {
    const { client, app } = await loginAs('owner');
    const { secret } = (await client.post('/api/auth/2fa/setup')).body;
    const code = await totp(secret, { now: clock.getTime() });
    expect((await client.post('/api/auth/2fa/enable', { code })).status).toBe(200);
    const fresh = createTestClient(app);
    const login = (otp?: string) => fresh.post('/api/auth/login', { email: 'owner@example.com', password: 'correct-horse-battery', otp });
    expectApiError(await login(), 401, 'otp_required');
    expectApiError(await login('000000'), 401, 'invalid_credentials');
    expect((await login(code)).status).toBe(401); // 有効化に使ったコードの再利用は不可
    clock = new Date(clock.getTime() + 30_000);
    expect((await login(await totp(secret, { now: clock.getTime() }))).status).toBe(200);
  });
});
