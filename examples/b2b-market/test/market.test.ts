import { describe, expect, it } from 'vitest';
import { OP_REG, PW, world, type World } from './helpers';
import { expectApiError } from '../src/lib/apiTestKit';
import { dueDate } from '../src/billing';
import { orderFlow } from '../src/orders';

const NOV_CLOSE = '2026-12-02T01:00:00Z';
async function withProducts(o: Parameters<typeof world>[0] = {}) {
  const w = await world(o);
  const p = {
    tea: await w.product(w.c.a, 'TEA', 1005, { taxRate: 8, stock: 50 }),     // 軽減税率
    mug: await w.product(w.c.a, 'MUG', 2200, { taxRate: 10, stock: 20 }),
    box: await w.product(w.c.a, 'BOX', 10000, { stock: 5, minLot: 2 }),
    other: await w.product(w.c.b, 'OTHER', 500, { stock: 10 }),
  };
  return { ...w, p };
}
const stock = (w: World, id: string) => (w.db.prepare('SELECT stock FROM products WHERE id = ?').get(id) as { stock: number }).stock;

describe('状態遷移の定義', () => {
  it('受注フローの定義に誤りがない / 図を出せる', () => {
    expect(orderFlow.validate()).toEqual([]);
    expect(orderFlow.toMermaid()).toContain('placed --> accepted: accept');
  });
});

describe('注文', () => {
  it('税率ごとに税額を出し、在庫を引き当て、採番する', async () => {
    const w = await withProducts();
    const r = await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.tea, qty: 3 }, { productId: w.p.mug, qty: 1 }]);
    expect(r.status).toBe(201);
    const o = r.body.order;
    expect(o.number).toBe('ORD-202610-0001');
    // 軽減 3,015 円 → 税 241(floor 241.2)、標準 2,200 円 → 税 220
    expect(o.byRate).toEqual([{ rate: 10, subtotal: 2200, tax: 220, total: 2420 }, { rate: 8, subtotal: 3015, tax: 241, total: 3256 }]);
    expect([o.subtotal, o.tax, o.total]).toEqual([5215, 461, 5676]);
    expect([stock(w, w.p.tea), stock(w, w.p.mug)]).toEqual([47, 19]);
    const view = (await w.c.a.get(`/api/orders/${o.id}`)).body.order;
    expect(view.allowed).toEqual(['accept', 'reject']); // ブランドから見て今できる操作
    expect((await w.c.r1.get(`/api/orders/${o.id}`)).body.order.allowed).toEqual(['cancel']);
    expect((await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }])).body.order.number).toBe('ORD-202610-0002');
  });
  it('Idempotency-Key: 再送しても 1 回しか注文されない。別内容・欠落は拒否、別の利用者のキーとは衝突しない', async () => {
    const w = await withProducts();
    const lines = [{ productId: w.p.mug, qty: 2 }];
    const first = await w.order(w.c.r1, w.ids.brandA, lines, 'same-key');
    const again = await w.order(w.c.r1, w.ids.brandA, lines, 'same-key');
    expect(again.body.order.id).toBe(first.body.order.id);
    expect(again.headers.get('idempotent-replayed')).toBe('true');
    expect(first.headers.get('idempotent-replayed')).toBeNull();
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM orders').get() as { n: number }).n).toBe(1);
    expect(stock(w, w.p.mug)).toBe(18);
    expectApiError(await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.mug, qty: 3 }], 'same-key'), 422, 'idempotency_conflict');
    expectApiError(await w.c.r1.post('/api/orders', { brandId: w.ids.brandA, lines }), 422);
    expect((await w.order(w.c.r2, w.ids.brandA, lines, 'same-key')).body.order.id).not.toBe(first.body.order.id);
  });
  it('再起動(アプリの作り直し)をまたいでも、同じキーの再送は同じ注文を返す', async () => {
    const w = await withProducts();
    const lines = [{ productId: w.p.mug, qty: 2 }];
    const first = await w.order(w.c.r1, w.ids.brandA, lines, 'restart-key');
    const { buildApp } = await import('../src/app');
    const { createTestClient } = await import('../src/lib/apiTestKit');
    const app2 = buildApp({ db: w.db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, now: () => w.clock.get(), log: () => {} }); // 新しいプロセスを想定
    const c2 = createTestClient(app2.app);
    c2.setToken((await w.client().post('/api/auth/login', { email: 'r1@example.com', password: PW })).body.accessToken);
    const again = await c2.post('/api/orders', { brandId: w.ids.brandA, lines }, { 'idempotency-key': 'restart-key' });
    expect(again.body.order.id).toBe(first.body.order.id);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM orders').get() as { n: number }).n).toBe(1);
    expect(stock(w, w.p.mug)).toBe(18);
  });
  it('同時に最後の在庫を取り合っても、片方だけが成功し在庫はマイナスにならない', async () => {
    const w = await withProducts();
    const lines = [{ productId: w.p.box, qty: 3 }]; // 在庫 5、3 個ずつ
    const rs = await Promise.all([w.order(w.c.r1, w.ids.brandA, lines), w.order(w.c.r2, w.ids.brandA, lines)]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(stock(w, w.p.box)).toBe(2);
  });
  it('入力の誤り: 在庫不足・最小ロット・重複行・他ブランドの商品・停止中・数量・存在しないブランド', async () => {
    const w = await withProducts();
    const bad = async (lines: { productId: string; qty: number }[], status: number, brand = w.ids.brandA) => expectApiError(await w.order(w.c.r1, brand, lines), status);
    await bad([{ productId: w.p.box, qty: 6 }], 409);                         // 在庫 5
    await bad([{ productId: w.p.box, qty: 1 }], 422);                         // 最小ロット 2
    await bad([{ productId: w.p.mug, qty: 1 }, { productId: w.p.mug, qty: 1 }], 422);
    await bad([{ productId: w.p.other, qty: 1 }], 404);                       // ブランド B の商品
    await bad([{ productId: w.p.mug, qty: 0 }], 422);
    await bad([{ productId: w.p.mug, qty: 1.5 }], 422);
    await bad([{ productId: w.p.mug, qty: 1 }], 404, crypto.randomUUID());
    await bad([{ productId: w.p.mug, qty: 1 }], 404, w.ids.r2);              // 小売店の ID はブランドではない
    await bad([], 422);
    await w.c.a.patch(`/api/products/${w.p.mug}`, { active: false });
    await bad([{ productId: w.p.mug, qty: 1 }], 404);
    expect(stock(w, w.p.box)).toBe(5); // 失敗した注文は在庫を動かしていない(途中まで引き当てたものも戻る)
    await bad([{ productId: w.p.tea, qty: 1 }, { productId: w.p.box, qty: 99 }], 409);
    expect(stock(w, w.p.tea)).toBe(50);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM sequences').get() as { n: number }).n).toBe(0); // 採番も戻っている(欠番なし)
  });
  it('権限: 注文できるのは有効な小売店だけ。ブランド・運営・停止中の小売店は不可', async () => {
    const w = await withProducts();
    const lines = [{ productId: w.p.mug, qty: 1 }];
    expectApiError(await w.order(w.c.a, w.ids.brandA, lines), 403);
    expectApiError(await w.order(w.c.op, w.ids.brandA, lines), 403);
    expectApiError(await w.client().post('/api/orders', { brandId: w.ids.brandA, lines }), 401);
    w.db.prepare("UPDATE organizations SET status = 'suspended' WHERE id = ?").run(w.ids.r1);
    expectApiError(await w.order(w.c.r1, w.ids.brandA, lines), 403);
  });
});

describe('与信枠', () => {
  it('枠を超える注文は拒否し、断り・取り消しで枠が戻り、在庫も戻る', async () => {
    const w = await withProducts();
    await w.c.op.post(`/api/organizations/${w.ids.r1}/credit-limit`, { creditLimit: 30_000 });
    const first = await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.box, qty: 2 }]); // 22,000
    expect(first.status).toBe(201);
    expect((await w.c.r1.get('/api/credit')).body.credit).toEqual({ limit: 30_000, used: 22_000, available: 8_000 });
    const over = await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.box, qty: 2 }]);
    expectApiError(over, 422, 'credit_exceeded');
    expect(stock(w, w.p.box)).toBe(3); // 拒否された注文の在庫は引き当てたままにしない
    await w.c.a.post(`/api/orders/${first.body.order.id}/reject`);
    expect(stock(w, w.p.box)).toBe(5);
    expect((await w.c.r1.get('/api/credit')).body.credit.used).toBe(0);
    expect((await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.box, qty: 2 }])).status).toBe(201);
    expectApiError(await w.c.a.get('/api/credit'), 403);
  });
  it('請求済み・未入金の残高も枠を使う。入金すると戻る。運営は枠を即時に変えられる', async () => {
    const w = await withProducts();
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 10 }], '2026-10-20T01:00:00Z'); // 24,200
    expect((await w.c.r1.get('/api/credit')).body.credit.used).toBe(24_200);
    w.clock.set('2026-11-02T01:00:00Z');
    const inv = (await w.c.op.post('/api/billing/close', { month: '2026-10' })).body.issued[0];
    expect((await w.c.r1.get('/api/credit')).body.credit.used).toBe(24_200); // 請求に変わっても同じ(二重に数えない)
    await w.c.op.post(`/api/invoices/${inv.id}/payments`, { amount: 24_200, receivedOn: '2026-11-20' });
    expect((await w.c.r1.get('/api/credit')).body.credit.used).toBe(0);
    expectApiError(await w.c.r1.post(`/api/organizations/${w.ids.r1}/credit-limit`, { creditLimit: 1 }), 403);
    expectApiError(await w.c.op.post(`/api/organizations/${w.ids.brandA}/credit-limit`, { creditLimit: 1 }), 404);
    expectApiError(await w.c.op.post(`/api/organizations/${w.ids.r1}/credit-limit`, { creditLimit: -1 }), 422);
  });
});

describe('受注の流れ', () => {
  const mk = async () => {
    const w = await withProducts();
    const id = (await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }])).body.order.id as string;
    return { w, id, act: (c: typeof w.c.a, ev: string, body?: object) => c.post(`/api/orders/${id}/${ev}`, body) };
  };
  it('承諾 → 出荷(追跡番号が必要) → 納品。終了後は何もできない', async () => {
    const { w, id, act } = await mk();
    expect((await act(w.c.a, 'accept')).body.order.status).toBe('accepted');
    expectApiError(await act(w.c.a, 'ship'), 422); // 追跡番号なし
    expectApiError(await act(w.c.a, 'ship', { trackingNo: 'bad number!' }), 422);
    expect((await act(w.c.a, 'ship', { trackingNo: 'YM-123' })).body.order.status).toBe('shipped');
    expect((await w.c.a.get(`/api/orders/${id}`)).body.order.trackingNo).toBe('YM-123');
    expect((await act(w.c.r1, 'deliver')).body.order.status).toBe('delivered');
    expect((await w.c.r1.get(`/api/orders/${id}`)).body.order.deliveredAt).toBeTruthy();
    for (const [c, ev] of [[w.c.r1, 'cancel'], [w.c.a, 'reject'], [w.c.r1, 'deliver']] as const) expectApiError(await act(c, ev), 409);
  });
  it('立場の違う操作は 403、順序の違う操作は 409、存在しない操作は 404', async () => {
    const { w, act } = await mk();
    expectApiError(await act(w.c.r1, 'accept'), 403);
    expectApiError(await act(w.c.a, 'cancel'), 403);
    expectApiError(await act(w.c.a, 'deliver'), 409); // 受付前の注文には納品確認という操作自体が無い(状態の誤りが先に判定される)
    expectApiError(await act(w.c.a, 'ship', { trackingNo: 'X' }), 409); // 未承諾
    expectApiError(await act(w.c.r1, 'explode'), 404);
    expectApiError(await act(w.c.op, 'accept'), 403); // 運営は注文を動かせない
  });
  it('関係ない取引先からは存在しない(404)。運営は閲覧できる', async () => {
    const { w, id, act } = await mk();
    expectApiError(await w.c.r2.get(`/api/orders/${id}`), 404);
    expectApiError(await w.c.b.get(`/api/orders/${id}`), 404);
    expectApiError(await act(w.c.b, 'accept'), 404);
    expectApiError(await act(w.c.r2, 'cancel'), 404);
    expect((await w.c.op.get(`/api/orders/${id}`)).status).toBe(200);
    expect((await w.c.r2.get('/api/orders')).body.orders).toEqual([]);
    expect((await w.c.a.get('/api/orders')).body.orders).toHaveLength(1);
    expect((await w.c.b.get('/api/orders')).body.orders).toEqual([]);
  });
  it('小売店は受付前なら取り消せ、在庫が戻る。承諾後は取り消せない', async () => {
    const { w, act } = await mk();
    expect(stock(w, w.p.mug)).toBe(19);
    expect((await act(w.c.r1, 'cancel')).body.order.status).toBe('cancelled');
    expect(stock(w, w.p.mug)).toBe(20);
    const second = (await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }])).body.order.id as string;
    await w.c.a.post(`/api/orders/${second}/accept`);
    expectApiError(await w.c.r1.post(`/api/orders/${second}/cancel`), 409);
    expectApiError(await w.c.a.post(`/api/orders/${second}/accept`), 409); // 二重の承諾
    expect((await w.c.a.post(`/api/orders/${second}/reject`)).body.order.status).toBe('rejected'); // 承諾後でもブランドは断れる(在庫不備など)
    expect(stock(w, w.p.mug)).toBe(20);
  });
  it('操作の履歴(誰がいつ何を)が残る', async () => {
    const { w, id, act } = await mk();
    await act(w.c.a, 'accept');
    const h = w.db.prepare("SELECT action, actor, new_values FROM audit_log WHERE table_name = 'orders' AND row_id = ? ORDER BY id").all(id) as { action: string; actor: string; new_values: string }[];
    expect(h.map((x) => x.action)).toEqual(['insert', 'update']);
    expect(h.every((x) => /^user:\d+$/.test(x.actor))).toBe(true);
    expect(JSON.parse(h[1]!.new_values).status).toBe('accepted');
    expect(h[0]!.actor).not.toBe(h[1]!.actor);
  });
});

describe('月次の締めと請求', () => {
  it('支払日の計算(月末・指定日・月またぎ・年またぎ・2 月)', () => {
    expect(dueDate('2026-10', 1, 0)).toBe('2026-11-30');
    expect(dueDate('2026-10', 1, 15)).toBe('2026-11-15');
    expect(dueDate('2026-12', 1, 0)).toBe('2027-01-31');
    expect(dueDate('2027-01', 1, 0)).toBe('2027-02-28');
    expect(dueDate('2028-01', 1, 0)).toBe('2028-02-29');
    expect(dueDate('2026-11', 3, 28)).toBe('2027-02-28');
    expect(dueDate('2026-10', 0, 0)).toBe('2026-10-31');
    expect(() => dueDate('2026-13', 1, 0)).toThrow(RangeError);
  });
  it('請求書は小売店ごとに 1 枚。消費税は請求書全体で税率ごとに 1 回だけ端数処理する', async () => {
    const w = await withProducts();
    for (let i = 0; i < 3; i++) await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.tea, qty: 1 }], `2026-10-${10 + i}T01:00:00Z`); // 1,005 円(8%)×3
    const orderTaxSum = (w.db.prepare('SELECT SUM(tax) AS s FROM orders').get() as { s: number }).s;
    expect(orderTaxSum).toBe(240); // 注文ごとに floor(80.4)=80 を足すと 240
    w.clock.set('2026-11-02T01:00:00Z');
    const r = await w.c.op.post('/api/billing/close', { month: '2026-10' });
    expect(r.status).toBe(201);
    expect(r.body.issued).toHaveLength(1);
    const inv = (await w.c.r1.get(`/api/invoices/${r.body.issued[0].id}`)).body.invoice;
    expect(inv).toMatchObject({ number: 'INV-202611-0001', month: '2026-10', dueOn: '2026-11-30', subtotal: 3015, tax: 241, total: 3256, paid: 0, status: 'issued', registrationNo: OP_REG });
    expect(inv.byRate).toEqual([{ rate: 8, subtotal: 3015, tax: 241, total: 3256 }]); // 3,015 × 8% = 241.2 → 241(合算した方が正しい)
    expect(inv.orders).toHaveLength(3);
  });
  it('同じ月を再度締めても二重に請求しない。締め前に終わっていない月・不正な月は拒否', async () => {
    const w = await withProducts();
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }], '2026-10-20T01:00:00Z');
    expectApiError(await w.c.op.post('/api/billing/close', { month: '2026-10' }), 422); // まだ 10 月(2026-10-20)
    w.clock.set('2026-11-02T01:00:00Z');
    expect((await w.c.op.post('/api/billing/close', { month: '2026-10' })).body.issued).toHaveLength(1);
    expect((await w.c.op.post('/api/billing/close', { month: '2026-10' })).body.issued).toHaveLength(0);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM invoices').get() as { n: number }).n).toBe(1);
    for (const m of ['2026-13', '2026-1', '', 'x']) expectApiError(await w.c.op.post('/api/billing/close', { month: m }), 422);
  });
  it('月の境目は JST: 10/31 24:30(JST)に納品した注文は 11 月分', async () => {
    const w = await withProducts();
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }], '2026-10-31T14:59:00Z'); // JST 10/31 23:59 → 10 月
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }], '2026-10-31T15:01:00Z'); // JST 11/1 00:01 → 11 月
    w.clock.set(NOV_CLOSE);
    const oct = (await w.c.op.post('/api/billing/close', { month: '2026-10' })).body.issued[0];
    const nov = (await w.c.op.post('/api/billing/close', { month: '2026-11' })).body.issued[0];
    expect([oct.total, nov.total]).toEqual([2420, 2420]);
    expect([oct.number, nov.number]).toEqual(['INV-202612-0001', 'INV-202612-0002']);
  });
  it('小売店ごとに別の請求書・支払日(R2 は翌月 15 日払い)。他社の請求書は見えない', async () => {
    const w = await withProducts();
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }], '2026-10-10T01:00:00Z');
    await w.deliver(w.c.r2, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 2 }], '2026-10-11T01:00:00Z');
    w.clock.set('2026-11-02T01:00:00Z');
    const { issued } = (await w.c.op.post('/api/billing/close', { month: '2026-10' })).body;
    expect(issued).toHaveLength(2);
    const mine = (await w.c.r2.get('/api/invoices')).body.invoices;
    expect(mine).toHaveLength(1);
    expect([mine[0].dueOn, mine[0].total]).toEqual(['2026-11-15', 4840]);
    const r1Inv = issued.find((i: { retailerId: string }) => i.retailerId === w.ids.r1).id;
    expectApiError(await w.c.r2.get(`/api/invoices/${r1Inv}`), 404);
    expect((await w.c.a.get('/api/invoices')).body.invoices).toEqual([]);
    expect((await w.c.op.get('/api/invoices')).body.invoices).toHaveLength(2);
    expectApiError(await w.c.r1.post('/api/billing/close', { month: '2026-10' }), 403);
    expectApiError(await w.c.a.post('/api/billing/close', { month: '2026-10' }), 403);
  });
});

describe('入金消込', () => {
  const setup = async () => {
    const w = await withProducts();
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 10 }], '2026-10-10T01:00:00Z'); // 24,200
    await w.deliver(w.c.r2, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 5 }], '2026-10-11T01:00:00Z');  // 12,100
    w.clock.set('2026-11-02T01:00:00Z');
    const { issued } = (await w.c.op.post('/api/billing/close', { month: '2026-10' })).body;
    const inv = (rid: string) => issued.find((i: { retailerId: string }) => i.retailerId === rid).id as string;
    const status = (id: string) => w.db.prepare('SELECT status, paid FROM invoices WHERE id = ?').get(id) as { status: string; paid: number };
    return { w, inv, status, post: (csv: string) => w.c.op.post('/api/payments/import', { csv }) };
  };
  it('半角カナ・法人格の略記・金額の表記ゆれを吸収して自動で消し込む', async () => {
    const { w, inv, status, post } = await setup();
    const r = await post('日付,振込人名義,金額\n2026/11/25,ﾕ)ﾔﾏﾀﾞｼﾖｳﾃﾝ,"24,200"\n2026-11-26,ｻﾄｳｻﾞﾂｶ(ｶ,¥12100\n');
    expect(r.body.matched).toHaveLength(2);
    expect(r.body.unmatched).toEqual([]);
    expect(status(inv(w.ids.r1))).toEqual({ status: 'paid', paid: 24_200 });
    expect(status(inv(w.ids.r2))).toEqual({ status: 'paid', paid: 12_100 });
    expect((w.db.prepare("SELECT received_on, source FROM payments ORDER BY id").all() as { received_on: string; source: string }[])[0]).toEqual({ received_on: '2026-11-25', source: 'bank_csv' });
  });
  it('同じ CSV を再度取り込んでも二重に入金されない(重複として人に回す)', async () => {
    const { w, inv, status, post } = await setup();
    const csv = '日付,振込人名義,金額\n2026-11-25,ﾔﾏﾀﾞｼﾖｳﾃﾝ,24200\n';
    expect((await post(csv)).body.matched).toHaveLength(1);
    const again = await post(csv);
    expect(again.body.matched).toEqual([]);
    expect(again.body.unmatched[0].reason).toBe('no_open_invoice'); // 請求は全額入金済み
    expect(status(inv(w.ids.r1)).paid).toBe(24_200);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM payments').get() as { n: number }).n).toBe(1);
  });
  it('確実でないものは消し込まず、理由つきで返す', async () => {
    const { w, inv, status, post } = await setup();
    const csv = ['日付,振込人名義,金額',
      '2026-11-25,ﾏﾂﾓﾄｼﾖｳｼﾞ,24200',          // 未登録の名義
      '2026-11-25,ﾔﾏﾀﾞｼﾖｳﾃﾝ,20000',           // 請求残高と違う(分割・一部)
      '2026-11-25,ﾔﾏﾀﾞｼﾖｳﾃﾝ,30000',           // 請求を超える
      '2026-11-25,ﾔﾏﾀﾞｼﾖｳﾃﾝ,abc',             // 金額が読めない
      'あした,ﾔﾏﾀﾞｼﾖｳﾃﾝ,24200',               // 日付が読めない
      '2026-11-25,ﾔﾏﾀﾞｼﾖｳﾃﾝ,-24200'].join('\n'); // マイナス
    const r = await post(csv);
    expect(r.body.matched).toEqual([]);
    expect(r.body.unmatched.map((u: { reason: string }) => u.reason)).toEqual(['unknown_payer', 'amount_mismatch', 'over_payment', 'bad_row', 'bad_row', 'bad_row']);
    expect(r.body.unmatched.map((u: { row: number }) => u.row)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(status(inv(w.ids.r1))).toEqual({ status: 'issued', paid: 0 });
  });
  it('名義が複数の小売店に該当するときは先頭を選ばず人に回す', async () => {
    const { w, status, inv, post } = await setup();
    w.db.prepare('UPDATE organizations SET payer_key = (SELECT payer_key FROM organizations WHERE id = ?) WHERE id = ?').run(w.ids.r1, w.ids.r2);
    const r = await post('日付,振込人名義,金額\n2026-11-25,ﾔﾏﾀﾞｼﾖｳﾃﾝ,24200\n');
    expect(r.body.unmatched[0].reason).toBe('ambiguous_payer');
    expect(status(inv(w.ids.r1)).paid).toBe(0);
  });
  it('同じ小売店の複数の未入金の請求は、金額が一致するものに消し込む。同額の行が複数あれば別々の入金', async () => {
    const w = await withProducts();
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 5 }], '2026-10-10T01:00:00Z'); // 12,100
    w.clock.set('2026-11-02T01:00:00Z');
    await w.c.op.post('/api/billing/close', { month: '2026-10' });
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 5 }], '2026-11-10T01:00:00Z'); // 12,100(同額)
    w.clock.set('2026-12-02T01:00:00Z');
    await w.c.op.post('/api/billing/close', { month: '2026-11' });
    const r = await w.c.op.post('/api/payments/import', { csv: '日付,振込人名義,金額\n2026-12-10,ﾔﾏﾀﾞｼﾖｳﾃﾝ,12100\n2026-12-10,ﾔﾏﾀﾞｼﾖｳﾃﾝ,12100\n' });
    expect(r.body.matched).toHaveLength(2);
    expect(new Set(r.body.matched.map((m: { invoiceId: string }) => m.invoiceId)).size).toBe(2); // 古い請求から順に別々の請求へ
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM invoices WHERE status = 'paid'").get() as { n: number }).n).toBe(2);
  });
  it('CSV の形式の誤りは 422。取り込みは運営の管理者だけ', async () => {
    const { w, post } = await setup();
    expectApiError(await post('date,payer,amount\n1,2,3'), 422);
    expectApiError(await post(''), 422);
    expectApiError(await post('日付,振込人名義,金額\n"unterminated'), 422);
    expectApiError(await w.c.r1.post('/api/payments/import', { csv: '日付,振込人名義,金額\n' }), 403);
    expect((await post('日付,振込人名義,金額\n')).body).toEqual({ matched: [], unmatched: [] });
  });
  it('手入力の入金: 一部入金 → 残りで完了。超過・不正は拒否', async () => {
    const { w, inv, status } = await setup();
    const id = inv(w.ids.r1);
    expect((await w.c.op.post(`/api/invoices/${id}/payments`, { amount: 10_000, receivedOn: '2026-11-20' })).body.invoice).toMatchObject({ paid: 10_000, status: 'issued' });
    expectApiError(await w.c.op.post(`/api/invoices/${id}/payments`, { amount: 14_201, receivedOn: '2026-11-21' }), 409);
    expect((await w.c.op.post(`/api/invoices/${id}/payments`, { amount: 14_200, receivedOn: '2026-11-21' })).body.invoice).toMatchObject({ paid: 24_200, status: 'paid' });
    expect(status(id).status).toBe('paid');
    expectApiError(await w.c.op.post(`/api/invoices/${id}/payments`, { amount: 1, receivedOn: '2026-11-22' }), 409);
    expectApiError(await w.c.op.post(`/api/invoices/${id}/payments`, { amount: 0, receivedOn: '2026-11-22' }), 422);
    expectApiError(await w.c.op.post(`/api/invoices/${id}/payments`, { amount: 5, receivedOn: '11/22' }), 422);
    expectApiError(await w.c.op.post(`/api/invoices/${crypto.randomUUID()}/payments`, { amount: 5, receivedOn: '2026-11-22' }), 404);
    expectApiError(await w.c.r1.post(`/api/invoices/${id}/payments`, { amount: 5, receivedOn: '2026-11-22' }), 403);
    expect(() => w.db.prepare('UPDATE invoices SET paid = total + 1 WHERE id = ?').run(id)).toThrow(); // DB の制約でも超過を許さない
  });
});

describe('ブランドへの支払い', () => {
  it('納品済みの売上から手数料と手数料の消費税を引く。二重に支払わない', async () => {
    const w = await withProducts();
    await w.deliver(w.c.r1, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 10 }, { productId: w.p.tea, qty: 3 }], '2026-10-10T01:00:00Z'); // 税抜 25,015 / 税込 27,456
    await w.deliver(w.c.r2, w.c.a, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }], '2026-10-12T01:00:00Z'); // 税抜 2,200 / 税込 2,420
    await w.deliver(w.c.r1, w.c.b, w.ids.brandB, [{ productId: w.p.other, qty: 4 }], '2026-10-13T01:00:00Z'); // 税抜 2,000 / 税込 2,200
    const sumsA = w.db.prepare("SELECT SUM(subtotal) AS s, SUM(total) AS t FROM orders WHERE brand_id = ?").get(w.ids.brandA) as { s: number; t: number };
    expect([sumsA.s, sumsA.t]).toEqual([27_215, 29_876]);
    w.clock.set('2026-11-02T01:00:00Z');
    const r = await w.c.op.post('/api/payouts/close', { month: '2026-10' });
    expect(r.status).toBe(201);
    const a = r.body.payouts.find((p: { brandId: string }) => p.brandId === w.ids.brandA);
    // 手数料 10% = floor(27,215 × 0.1) = 2,721、その消費税 = floor(272.1) = 272、支払額 = 29,876 − 2,721 − 272
    expect(a).toMatchObject({ gross: 29_876, fee: 2_721, feeTax: 272, net: 26_883, payOn: '2026-11-30' });
    const b = r.body.payouts.find((p: { brandId: string }) => p.brandId === w.ids.brandB);
    expect(b).toMatchObject({ gross: 2_200, fee: 100, feeTax: 10, net: 2_090 }); // 5% = 100
    expect((await w.c.op.post('/api/payouts/close', { month: '2026-10' })).body.payouts).toEqual([]);
    expect((await w.c.a.get('/api/payouts')).body.payouts).toHaveLength(1); // 自分の分だけ
    expect((await w.c.b.get('/api/payouts')).body.payouts[0].net).toBe(2_090);
    expect((await w.c.r1.get('/api/payouts')).body.payouts).toEqual([]);
    expect((await w.c.op.get('/api/payouts')).body.payouts).toHaveLength(2);
    expectApiError(await w.c.a.post('/api/payouts/close', { month: '2026-10' }), 403);
  });
});

describe('運営の管理機能・商品', () => {
  it('組織の登録: 登録番号は形式を検証して正規化。管理者は運営の組織だけ', async () => {
    const w = await withProducts();
    const mk = (b: object) => w.c.op.post('/api/organizations', { kind: 'brand', name: '新ブランド', ...b });
    const ok = await mk({ invoiceRegNo: 'Ｔ７０００－０１２０－５０００２', commissionBp: 800 });
    expect(ok.status).toBe(201);
    expect(ok.body.organization).toMatchObject({ invoiceRegNo: OP_REG, commissionBp: 800 });
    expectApiError(await mk({ invoiceRegNo: 'T123' }), 422);
    expectApiError(await mk({ commissionBp: 5001 }), 422);
    expectApiError(await w.c.r1.post('/api/organizations', { kind: 'brand', name: 'x' }), 403);
    expectApiError(await w.c.op.post('/api/users', { email: 'x@example.com', password: PW, orgId: ok.body.organization.id, role: 'admin' }), 422); // 運営以外は管理者にできない
    expectApiError(await w.c.op.post('/api/users', { email: 'x@example.com', password: PW, orgId: crypto.randomUUID() }), 422);
    expect((await w.c.op.post('/api/users', { email: 'x@example.com', password: PW, orgId: ok.body.organization.id })).status).toBe(201);
    expectApiError(await w.c.op.post('/api/users', { email: 'x@example.com', password: PW, orgId: ok.body.organization.id }), 409);
    expectApiError(await w.client().post('/api/auth/register', { email: 'z@example.com', password: PW }), 401);
  });
  it('商品: ブランドだけが自社の商品を作る・変える。SKU 重複は 409。税率は 8/10 のみ', async () => {
    const w = await withProducts();
    expectApiError(await w.c.a.post('/api/products', { sku: 'TEA', name: 'x', price: 100 }), 409);
    expectApiError(await w.c.a.post('/api/products', { sku: 'NEW', name: 'x', price: 100, taxRate: 9 }), 422);
    expectApiError(await w.c.a.post('/api/products', { sku: 'NEW', name: 'x', price: 0 }), 422);
    expectApiError(await w.c.a.post('/api/products', { sku: 'a b', name: 'x', price: 1 }), 422);
    expectApiError(await w.c.r1.post('/api/products', { sku: 'N', name: 'x', price: 1 }), 403);
    expectApiError(await w.c.b.patch(`/api/products/${w.p.mug}`, { price: 1 }), 404); // 他社の商品
    expectApiError(await w.c.a.patch(`/api/products/${w.p.mug}`, {}), 422);
    expect((await w.c.a.patch(`/api/products/${w.p.mug}`, { stock: 0 })).status).toBe(200);
    expectApiError(await w.order(w.c.r1, w.ids.brandA, [{ productId: w.p.mug, qty: 1 }]), 409);
    const list = (await w.c.r1.get(`/api/products?brandId=${w.ids.brandA}`)).body.products;
    expect(list.map((p: { sku: string }) => p.sku)).toEqual(['BOX', 'MUG', 'TEA']);
    expectApiError(await w.c.r1.get('/api/products'), 422);
  });
  it('停止中の取引先はログイン後も API を使えない', async () => {
    const w = await withProducts();
    w.db.prepare("UPDATE organizations SET status = 'suspended' WHERE id = ?").run(w.ids.r2);
    expectApiError(await w.c.r2.get('/api/orders'), 403);
    expect((await w.c.r1.get('/api/orders')).status).toBe(200);
  });
});
