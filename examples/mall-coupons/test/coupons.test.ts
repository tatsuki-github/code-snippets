import { describe, expect, it } from 'vitest';
import { world } from './helpers';

/** ランチ 10%(上限 150 円・平日 11〜14 時・割合の排他グループ)、ゴールド 300 円引き(要受け取り・2,000 円以上・1 人 1 回)、初回 20%(同じ排他グループ) */
async function setup() {
  const w = await world();
  const lunch = await w.coupon('LUNCH10', 'ランチ 10%', { kind: 'percent', value: 10, maxDiscount: 150, windows: [{ days: [1, 2, 3, 4, 5], from: '11:00', to: '14:00' }], exclusiveGroup: 'pct' });
  const gold = await w.coupon('GOLD300', 'ゴールド 300 円引き', { kind: 'fixed', value: 300, minSpend: 2000, segments: ['gold'], perUserLimit: 1 }, true);
  const first = await w.coupon('FIRST20', '初回 20%', { kind: 'percent', value: 20, firstPurchaseOnly: true, exclusiveGroup: 'pct' });
  return { w, lunch, gold, first };
}

describe('試算', () => {
  it('初回は 20%(440 円)がランチ 10%(150 円)より得で、同じ排他グループなので 1 枚だけ。要受け取りのクーポンは受け取るまで候補に出ない。受け取ると併用(440 + 300)', async () => {
    const { w, lunch, gold, first } = await setup();
    let r = (await w.a.post('/api/cart/preview', { store: 'cafe', items: w.items })).body;
    expect(r).toMatchObject({ subtotal: 2200, discount: 440, total: 1760, picked: [first] }); expect(r.evaluations.GOLD300).toBeUndefined();
    expect((await w.a.post(`/api/coupons/${gold}/claim`, {})).status).toBe(201);
    r = (await w.a.post('/api/cart/preview', { store: 'cafe', items: w.items })).body;
    expect(r).toMatchObject({ discount: 740, total: 1460 }); expect(r.picked.sort()).toEqual([first, gold].sort());
    expect(r.evaluations.LUNCH10).toMatchObject({ eligible: true, discount: 150 });
    expect(lunch).toBeGreaterThan(0);
  });
  it('使えないクーポンは理由つき(会員区分・時間帯)。B は ゴールドでないので受け取れない(409)', async () => {
    const { w, gold } = await setup();
    w.clock.set('2026-11-09T15:00:00');
    const r = (await w.b.post('/api/cart/preview', { store: 'cafe', items: w.items })).body;
    expect(r.evaluations.LUNCH10).toMatchObject({ eligible: false, reasons: ['outside_hours'] });
    const c = await w.b.post(`/api/coupons/${gold}/claim`, {}); expect(c.status).toBe(409); expect(c.body.error.details.reasons).toEqual(['segment_mismatch']);
  });
  it('指定したクーポンの検証: 使えないものは 409(理由)、併用できない組み合わせは 422、候補にない ID は 422', async () => {
    const { w, lunch, first } = await setup();
    w.clock.set('2026-11-09T15:00:00');
    const bad = await w.a.post('/api/cart/preview', { store: 'cafe', items: w.items, couponIds: [lunch] }); expect(bad.status).toBe(409); expect(bad.body.error.details).toEqual({ couponId: lunch, reasons: ['outside_hours'] });
    w.clock.set('2026-11-09T12:00:00');
    expect((await w.a.post('/api/cart/preview', { store: 'cafe', items: w.items, couponIds: [lunch, first] })).status).toBe(422); // 同じ排他グループ
    expect((await w.a.post('/api/cart/preview', { store: 'cafe', items: w.items, couponIds: [999] })).status).toBe(422);
    expect((await w.a.post('/api/cart/preview', { store: 'cafe', items: w.items, couponIds: [lunch] })).body.discount).toBe(150);
  });
});

describe('会計', () => {
  it('Idempotency-Key 必須。同じキーの再送は二重に使わない(replayed)。初回の 20% は 1 回目だけで、2 回目の会計では使われない', async () => {
    const { w, gold, first } = await setup(); await w.a.post(`/api/coupons/${gold}/claim`, {});
    expect((await w.a.post('/api/orders', { store: 'cafe', items: w.items })).status).toBe(422);
    const o1 = await w.order(w.a, 'k1');
    expect(o1.status).toBe(201); expect(o1.body).toMatchObject({ subtotal: 2200, discount: 740, total: 1460, replayed: false }); expect(o1.body.coupons.sort()).toEqual([first, gold].sort());
    expect((await w.order(w.a, 'k1')).body).toMatchObject({ orderId: o1.body.orderId, replayed: true });
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM redemptions').get() as any).n).toBe(2);
    const o2 = await w.order(w.a, 'k2'); // 初回は済み、ゴールドは 1 人 1 回で済み → ランチ 10%(150 円)だけ
    expect(o2.body).toMatchObject({ discount: 150, total: 2050 }); expect(o2.body.coupons).toHaveLength(1);
    expect((await w.order(w.a, 'k1', { items: [{ sku: 'x', category: 'food', price: 1, qty: 1 }] })).status).toBe(422); // 同じキーで内容が違う
  });
  it('全体の枚数の上限(先着 1 枚)。同時に会計が来ても 1 人だけ。指定したのに使えなければ 409', async () => {
    const w = await world();
    const q = await w.coupon('FIRST1', '先着 1 名', { kind: 'fixed', value: 100, totalQuota: 1 });
    const rs = await Promise.all([w.order(w.a, 'ka', { couponIds: [q] }), w.order(w.b, 'kb', { couponIds: [q] })]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM redemptions WHERE coupon_id = ?').get(q) as any).n).toBe(1);
    const auto = await w.order(w.b, 'kb2'); expect(auto.status).toBe(201); expect(auto.body.coupons).toEqual([]); // 自動の選択では上限に達したものを除く
  });
  it('1 日の回数の上限: 同じ日に 2 回目は使えないが、翌日は使える', async () => {
    const w = await world();
    await w.coupon('DAILY', '1日1回', { kind: 'fixed', value: 100, perUserPerDayLimit: 1 });
    expect((await w.order(w.a, 'd1')).body.discount).toBe(100); expect((await w.order(w.a, 'd2')).body.discount).toBe(0);
    w.clock.set('2026-11-10T12:00:00'); expect((await w.order(w.a, 'd3')).body.discount).toBe(100);
  });
});

describe('登録と権限', () => {
  it('クーポンの登録は管理者だけ。条件の誤り(割合が 100 超・時間帯の形式)は 422、同じコードは 409。受け取り不要のクーポンの受け取りは 409、二重の受け取りも 409', async () => {
    const { w, gold } = await setup();
    expect((await w.a.post('/api/coupons', { code: 'X', title: 'x', rule: { kind: 'fixed', value: 1 } })).status).toBe(403);
    expect((await w.admin.post('/api/coupons', { code: 'X', title: 'x', rule: { kind: 'percent', value: 150 } })).status).toBe(422);
    expect((await w.admin.post('/api/coupons', { code: 'LUNCH10', title: 'x', rule: { kind: 'fixed', value: 1 } })).status).toBe(409);
    await w.a.post(`/api/coupons/${gold}/claim`, {}); expect((await w.a.post(`/api/coupons/${gold}/claim`, {})).status).toBe(409);
    const free = await w.coupon('FREE', 'f', { kind: 'fixed', value: 1 }); expect((await w.a.post(`/api/coupons/${free}/claim`, {})).status).toBe(409);
    expect((await w.a.post('/api/coupons/999/claim', {})).status).toBe(404);
    expect((await w.a.put(`/api/members/${w.uid('b@x.example.com')}/segments`, { segments: ['gold'] })).status).toBe(403);
  });
});
