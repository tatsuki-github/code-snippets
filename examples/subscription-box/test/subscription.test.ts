import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('予定', () => {
  it('毎月 20 日。日曜は翌日に出荷、変更の締切は出荷の 3 出荷日前(日曜・祝日は数えない)、回数割引の見込み', async () => {
    const w = await world();
    const id = await w.subscribe();
    const u = (await w.sup.get(`/api/subscriptions/${id}`)).body.upcoming.slice(0, 4);
    expect(u.map((e: any) => [e.nominal, e.ship, e.changeDeadline, e.orderNo, e.discountPct])).toEqual([
      ['2026-11-20', '2026-11-20', '2026-11-17', 1, 10],
      ['2026-12-20', '2026-12-21', '2026-12-17', 2, 10], // 12/20 は日曜 → 12/21(月)に出荷
      ['2027-01-20', '2027-01-20', '2027-01-16', 3, 10], // 1/17 は日曜を飛ばす
      ['2027-02-20', '2027-02-20', '2027-02-17', 4, 15], // 4 回目から 15%
    ]);
    expect(u[0].changeable).toBe(true);
  });
  it('入力の誤り: 過去のお届け日・重複する商品・存在しない商品や顧客・存在しない契約', async () => {
    const w = await world();
    expect((await w.sup.post('/api/subscriptions', { customerId: w.customer, anchor: '2026-11-08', every: 1, unit: 'month', items: [{ productId: w.serum, qty: 1 }] })).status).toBe(422);
    expect((await w.sup.post('/api/subscriptions', { customerId: w.customer, anchor: '2026-11-20', every: 0, unit: 'month', items: [{ productId: w.serum, qty: 1 }] })).status).toBe(422);
    expect((await w.sup.post('/api/subscriptions', { customerId: w.customer, anchor: '2026-11-20', every: 1, unit: 'month', items: [{ productId: w.serum, qty: 1 }, { productId: w.serum, qty: 2 }] })).status).toBe(422);
    expect((await w.sup.post('/api/subscriptions', { customerId: w.customer, anchor: '2026-11-20', every: 1, unit: 'month', items: [{ productId: 999, qty: 1 }] })).status).toBe(422);
    expect((await w.sup.post('/api/subscriptions', { customerId: 999, anchor: '2026-11-20', every: 1, unit: 'month', items: [{ productId: w.serum, qty: 1 }] })).status).toBe(404);
    expect((await w.sup.get('/api/subscriptions/999')).status).toBe(404);
    expect((await w.sup.post('/api/products', { name: 'x', priceExcl: 1 })).status).toBe(403);
  });
});

describe('注文の確定バッチ', () => {
  it('変更の締切の翌日に確定。金額 = 7,000 − 10%(700) = 6,300、消費税 630、合計 6,930。何度流しても重複しない', async () => {
    const w = await world();
    const id = await w.subscribe();
    expect((await w.confirm('2026-11-17')).body.created).toEqual([]); // 締切の当日はまだ変更できる
    const r = (await w.confirm('2026-11-18')).body.created;
    expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ nominal: '2026-11-20', total: 6930 });
    expect((await w.confirm('2026-11-18')).body.created).toEqual([]);
    expect((await w.confirm('2026-11-19')).body.created).toEqual([]); // 12/20 分の締切(12/17)はまだ
    expect((await w.sup.get(`/api/subscriptions/${id}/orders`)).body[0]).toMatchObject({ orderNo: 1, discountPct: 10, subtotal: 7000, discount: 700, tax: 630, total: 6930, status: 'pending', shipDate: '2026-11-20' });
    expect(w.db.prepare('SELECT name, unit_price_excl AS p, qty FROM order_lines ORDER BY product_id').all()).toEqual([{ name: '美容液', p: 3000, qty: 1 }, { name: '化粧水', p: 2000, qty: 2 }]);
    expect((await w.sup.post('/api/jobs/confirm-orders', {})).status).toBe(403);
  });
  it('4 回目から割引が 15%(7,000 − 1,050 = 5,950、消費税 595、合計 6,545)。12/20 の分は日曜なので 12/21 出荷', async () => {
    const w = await world();
    const id = await w.subscribe();
    for (const d of ['2026-11-18', '2026-12-18', '2027-01-17', '2027-02-18']) await w.confirm(d);
    const o = (await w.sup.get(`/api/subscriptions/${id}/orders`)).body;
    expect(o.map((x: any) => [x.orderNo, x.discountPct, x.total, x.shipDate])).toEqual([[1, 10, 6930, '2026-11-20'], [2, 10, 6930, '2026-12-21'], [3, 10, 6930, '2027-01-20'], [4, 15, 6545, '2027-02-20']]);
  });
  it('バッチが止まっていた後に流すと、締切を過ぎた回をまとめて確定する(順番どおり)', async () => {
    const w = await world();
    const id = await w.subscribe();
    const r = (await w.confirm('2026-12-18')).body.created;
    expect(r.map((x: any) => x.nominal)).toEqual(['2026-11-20', '2026-12-20']);
    expect((await w.sup.get(`/api/subscriptions/${id}/orders`)).body.map((x: any) => x.orderNo)).toEqual([1, 2]);
  });
});

describe('スキップ・一時停止・内容の変更', () => {
  it('スキップした回は確定されず、回数にも数えない。取り消しも締切まで。締切後・予定にない日・二重は拒否', async () => {
    const w = await world();
    const id = await w.subscribe();
    expect((await w.sup.post(`/api/subscriptions/${id}/skips`, { nominal: '2026-12-20' })).status).toBe(201);
    expect((await w.sup.post(`/api/subscriptions/${id}/skips`, { nominal: '2026-12-20' })).status).toBe(409);
    expect((await w.sup.post(`/api/subscriptions/${id}/skips`, { nominal: '2026-12-21' })).status).toBe(422); // 名目の日ではなく出荷日
    const u = (await w.sup.get(`/api/subscriptions/${id}`)).body.upcoming;
    expect(u[1]).toMatchObject({ nominal: '2026-12-20', status: 'skipped', orderNo: null });
    expect(u[2]).toMatchObject({ nominal: '2027-01-20', orderNo: 2 });
    await w.confirm('2026-11-18'); await w.confirm('2026-12-18'); await w.confirm('2027-01-17');
    expect((await w.sup.get(`/api/subscriptions/${id}/orders`)).body.map((x: any) => [x.nominal, x.orderNo])).toEqual([['2026-11-20', 1], ['2027-01-20', 2]]);
    w.clock.set('2026-12-18T09:00:00'); // 12/20 分の締切(12/17)を過ぎた
    expect((await w.sup.delete(`/api/subscriptions/${id}/skips/2026-12-20`)).status).toBe(409);
    w.clock.set('2026-11-09T09:00:00');
    expect((await w.sup.delete(`/api/subscriptions/${id}/skips/2026-12-20`)).status).toBe(200); // 締切前なら取り消せる
  });
  it('締切を過ぎた回のスキップは 409(締切の日付を返す)。確定済みの回も不可', async () => {
    const w = await world('2026-11-18T09:00:00');
    const id = await w.subscribe({ anchor: '2026-11-20' });
    const r = await w.sup.post(`/api/subscriptions/${id}/skips`, { nominal: '2026-11-20' });
    expect(r.status).toBe(409); expect(r.body.error.message).toContain('2026-11-17');
    expect((await w.sup.post(`/api/subscriptions/${id}/skips`, { nominal: '2026-12-20' })).status).toBe(201); // 次の回は締切前
    await w.confirm('2026-11-18');
    expect((await w.sup.post(`/api/subscriptions/${id}/skips`, { nominal: '2026-11-20' })).status).toBe(409);
  });
  it('一時停止: 期間内の名目の日は確定されない。締切後・確定済みの回を含む期間は不可。再開できる', async () => {
    const w = await world();
    const id = await w.subscribe();
    const p = await w.sup.post(`/api/subscriptions/${id}/pauses`, { from: '2026-12-01', to: '2026-12-31' });
    expect(p.status).toBe(201);
    expect((await w.confirm('2026-12-18')).body.created.map((x: any) => x.nominal)).toEqual(['2026-11-20']); // 12/20 は停止中
    expect((await w.sup.get(`/api/subscriptions/${id}`)).body.upcoming[1]).toMatchObject({ nominal: '2026-12-20', status: 'paused' });
    expect((await w.sup.post(`/api/subscriptions/${id}/pauses`, { from: '2026-11-10', to: '2026-11-30' })).status).toBe(409); // 11/20 は確定済み
    expect((await w.sup.post(`/api/subscriptions/${id}/pauses`, { from: '2026-12-31', to: '2026-12-01' })).status).toBe(422);
    expect((await w.sup.post(`/api/subscriptions/${id}/pauses`, { from: '2026-11-01', to: '2026-11-05' })).status).toBe(422); // 過去
    expect((await w.sup.delete(`/api/subscriptions/${id}/pauses/${p.body.id}`)).status).toBe(200);
    expect((await w.confirm('2026-12-18')).body.created.map((x: any) => x.nominal)).toEqual(['2026-12-20']);
    expect((await w.sup.delete(`/api/subscriptions/${id}/pauses/999`)).status).toBe(404);
  });
  it('内容の変更: 次に確定する回の締切を過ぎたら、確定のバッチが済むまで不可。済めば次の回から反映される', async () => {
    const w = await world('2026-11-18T09:00:00');
    const id = await w.subscribe({ anchor: '2026-11-20' });
    const r = await w.sup.put(`/api/subscriptions/${id}/items`, { items: [{ productId: w.lotion, qty: 1 }] });
    expect(r.status).toBe(409);
    await w.confirm('2026-11-18');
    expect((await w.sup.put(`/api/subscriptions/${id}/items`, { items: [{ productId: w.lotion, qty: 1 }] })).status).toBe(200);
    await w.confirm('2026-12-18');
    const o = (await w.sup.get(`/api/subscriptions/${id}/orders`)).body;
    expect(o.map((x: any) => x.total)).toEqual([6930, 1980]); // 2 回目: 2,000 − 200 + 税 180
  });
});

describe('注文の状態と解約', () => {
  it('発送済みは取り消せない。取り消した注文は回数に数えない。解約するとバッチは何も作らず、変更もできない', async () => {
    const w = await world();
    const id = await w.subscribe();
    await w.confirm('2026-11-18'); await w.confirm('2026-12-18');
    const [o1, o2] = (await w.sup.get(`/api/subscriptions/${id}/orders`)).body;
    expect((await w.sup.put(`/api/orders/${o1.id}`, { status: 'shipped' })).status).toBe(200);
    expect((await w.sup.put(`/api/orders/${o1.id}`, { status: 'cancelled' })).status).toBe(409);
    expect((await w.sup.put(`/api/orders/${o2.id}`, { status: 'cancelled' })).status).toBe(200);
    expect((await w.sup.get(`/api/subscriptions/${id}`)).body.upcoming.find((e: any) => e.nominal === '2027-01-20').orderNo).toBe(2);
    expect((await w.sup.put('/api/orders/999', { status: 'shipped' })).status).toBe(404);
    expect((await w.sup.post(`/api/subscriptions/${id}/cancel`, {})).status).toBe(200);
    expect((await w.confirm('2027-01-17')).body.created).toEqual([]);
    expect((await w.sup.post(`/api/subscriptions/${id}/skips`, { nominal: '2027-01-20' })).status).toBe(409);
    expect((await w.sup.post(`/api/subscriptions/${id}/cancel`, {})).status).toBe(409);
    const log = w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'orders'").get() as any;
    expect(log.n).toBe(2);
  });
});
