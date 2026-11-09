import { describe, expect, it } from 'vitest';
import { bestCombination, evaluateCoupon, type Context, type Coupon } from '../scripts/catalog/biz-library/couponRules';

const at = (s: string) => Date.parse(`${s}+09:00`);
const ctx = (over: Partial<Context> = {}): Context => ({ now: at('2026-11-09T12:00:00'), store: 'cafe', items: [{ sku: 'a', category: 'drink', price: 600, qty: 2 }, { sku: 'b', category: 'food', price: 1000, qty: 1 }], user: { segments: ['gold'], purchases: 3 }, usage: { userTotal: 0, userToday: 0, totalUsed: 0 }, ...over }); // 2,200 円・月曜 12:00
const pct = (extra: Partial<Coupon> = {}): Coupon => ({ id: 'p', kind: 'percent', value: 10, ...extra });

describe('evaluateCoupon: 割引額', () => {
  it('割合は対象商品の小計 × 割合の端数切り捨て、上限額あり。定額は対象の小計を超えない', () => {
    expect(evaluateCoupon(pct(), ctx()).discount).toBe(220); expect(evaluateCoupon(pct({ value: 33 }), ctx()).discount).toBe(726); expect(evaluateCoupon(pct({ maxDiscount: 150 }), ctx()).discount).toBe(150);
    expect(evaluateCoupon({ id: 'f', kind: 'fixed', value: 300 }, ctx()).discount).toBe(300); expect(evaluateCoupon({ id: 'f', kind: 'fixed', value: 5000 }, ctx()).discount).toBe(2200);
    expect(evaluateCoupon(pct({ value: 100 }), ctx()).discount).toBe(2200);
  });
  it('対象カテゴリの商品だけが割引の対象(drink 1,200 円の 10% = 120)。対象の商品がなければ使えない', () => {
    expect(evaluateCoupon(pct({ categories: ['drink'] }), ctx())).toEqual({ eligible: true, reasons: [], discount: 120 });
    expect(evaluateCoupon(pct({ categories: ['book'] }), ctx())).toMatchObject({ eligible: false, reasons: ['no_eligible_items'] });
    expect(evaluateCoupon({ id: 'f', kind: 'fixed', value: 1500, categories: ['drink'] }, ctx()).discount).toBe(1200); // 対象の小計まで
  });
});

describe('evaluateCoupon: 条件(使えない理由は全部返す)', () => {
  it('有効期間: 開始以上・終了未満(終了ちょうどは切れている)', () => {
    const c = pct({ validFrom: at('2026-11-09T12:00:00'), validUntil: at('2026-11-09T12:00:01') });
    expect(evaluateCoupon(c, ctx()).eligible).toBe(true);
    expect(evaluateCoupon(c, ctx({ now: at('2026-11-09T11:59:59') })).reasons).toEqual(['not_started']); expect(evaluateCoupon(c, ctx({ now: at('2026-11-09T12:00:01') })).reasons).toEqual(['expired']);
  });
  it('曜日と時間帯(日本時間): 平日 11:00〜14:00。終了時刻ちょうどは対象外。日をまたぐ時間帯(22:00〜02:00)', () => {
    const lunch = pct({ windows: [{ days: [1, 2, 3, 4, 5], from: '11:00', to: '14:00' }] });
    expect(evaluateCoupon(lunch, ctx()).eligible).toBe(true);
    for (const t of ['2026-11-09T10:59:00', '2026-11-09T14:00:00', '2026-11-08T12:00:00' /* 日曜 */]) expect(evaluateCoupon(lunch, ctx({ now: at(t) })).reasons, t).toEqual(['outside_hours']);
    const night = pct({ windows: [{ days: [5], from: '22:00', to: '02:00' }] }); // 金曜の枠: 金曜 22:00 〜 土曜 02:00
    for (const [t, ok] of [['2026-11-13T23:30:00', true], ['2026-11-14T01:00:00', true], ['2026-11-14T02:00:00', false], ['2026-11-13T01:00:00', false], ['2026-11-13T12:00:00', false], ['2026-11-14T23:00:00', false]] as const) expect(evaluateCoupon(night, ctx({ now: at(t) })).eligible, t).toBe(ok);
  });
  it('店舗・会員区分(セグメント)・初回購入のみ・買い上げ金額の下限(カート全体)', () => {
    expect(evaluateCoupon(pct({ stores: ['shoes'] }), ctx()).reasons).toEqual(['wrong_store']);
    expect(evaluateCoupon(pct({ segments: ['platinum', 'silver'] }), ctx()).reasons).toEqual(['segment_mismatch']); expect(evaluateCoupon(pct({ segments: ['gold'] }), ctx()).eligible).toBe(true);
    expect(evaluateCoupon(pct({ firstPurchaseOnly: true }), ctx()).reasons).toEqual(['not_first_purchase']); expect(evaluateCoupon(pct({ firstPurchaseOnly: true }), ctx({ user: { segments: [], purchases: 0 } })).eligible).toBe(true);
    expect(evaluateCoupon(pct({ minSpend: 2201 }), ctx()).reasons).toEqual(['below_min_spend']); expect(evaluateCoupon(pct({ minSpend: 2200 }), ctx()).eligible).toBe(true);
  });
  it('回数の上限: 1 人あたり・1 人 1 日あたり・全体の枚数。上限ちょうどに達していたら使えない', () => {
    const c = pct({ perUserLimit: 2, perUserPerDayLimit: 1, totalQuota: 100 });
    expect(evaluateCoupon(c, ctx({ usage: { userTotal: 1, userToday: 0, totalUsed: 99 } })).eligible).toBe(true);
    expect(evaluateCoupon(c, ctx({ usage: { userTotal: 2, userToday: 1, totalUsed: 100 } })).reasons).toEqual(['user_limit', 'user_daily_limit', 'quota_exhausted']);
  });
  it('複数の条件に当たれば、理由を全部返す。不正な入力は例外', () => {
    expect(evaluateCoupon(pct({ stores: ['x'], minSpend: 99999, firstPurchaseOnly: true }), ctx()).reasons).toEqual(['wrong_store', 'not_first_purchase', 'below_min_spend']);
    expect(() => evaluateCoupon(pct({ value: 0 }), ctx())).toThrow(); expect(() => evaluateCoupon(pct({ value: 101 }), ctx())).toThrow(); expect(() => evaluateCoupon({ id: 'f', kind: 'fixed', value: 1.5 }, ctx())).toThrow();
    expect(() => evaluateCoupon(pct({ windows: [{ days: [7], from: '10:00', to: '11:00' }] }), ctx())).toThrow(/days/); expect(() => evaluateCoupon(pct({ windows: [{ days: [1], from: '25:00', to: '11:00' }] }), ctx())).toThrow(/invalid time/);
    expect(() => evaluateCoupon(pct(), ctx({ items: [{ sku: 'a', category: 'x', price: -1, qty: 1 }] }))).toThrow(/invalid item/);
  });
});

describe('bestCombination', () => {
  it('併用できるものは合わせる。同じ排他グループは 1 枚だけ(割引の大きいほう)。単独専用は他と併用しない', () => {
    const a = pct({ id: 'a', value: 10, exclusiveGroup: 'pct' }), b = pct({ id: 'b', value: 20, exclusiveGroup: 'pct' }), f = { id: 'f', kind: 'fixed' as const, value: 300 };
    const r = bestCombination([a, b, f], ctx());
    expect(r.picked.sort()).toEqual(['b', 'f']); expect(r.discount).toBe(440 + 300); // b は 2,200 の 20% = 440
    const solo = pct({ id: 'solo', value: 30, exclusive: true });
    expect(bestCombination([solo, a, f], ctx()).picked).toEqual(['solo']); // 660 > 220 + 300
    expect(bestCombination([{ ...solo, value: 5 }, a, f], ctx()).picked.sort()).toEqual(['a', 'f']); // 110 < 520
  });
  it('合計はカートの小計を超えない。使えないクーポンは入れず理由を返す。使えるものがなければ空', () => {
    const r = bestCombination([{ id: 'x', kind: 'fixed', value: 2000 }, { id: 'y', kind: 'fixed', value: 1000 }], ctx());
    expect(r.discount).toBe(2200); expect(r.picked.sort()).toEqual(['x', 'y']);
    const none = bestCombination([pct({ id: 'z', stores: ['other'] })], ctx());
    expect(none).toMatchObject({ picked: [], discount: 0 }); expect(none.evaluations.z!.reasons).toEqual(['wrong_store']);
    expect(bestCombination([], ctx())).toMatchObject({ picked: [], discount: 0 });
  });
  it('回数・枚数の上限はクーポンごと: usage を関数で渡すと、複数のクーポンの判定にそれぞれの利用状況が使われる(1 つの値だと全クーポンに同じ値が使われる)', () => {
    const a = pct({ id: 'a', value: 10, totalQuota: 5 }), b = { id: 'b', kind: 'fixed' as const, value: 100, perUserLimit: 1 };
    const used = (id: string) => (id === 'a' ? { userTotal: 0, userToday: 0, totalUsed: 5 } : { userTotal: 1, userToday: 0, totalUsed: 0 });
    const r = bestCombination([a, b], ctx({ usage: used }));
    expect(r).toMatchObject({ picked: [], discount: 0 }); expect(r.evaluations.a!.reasons).toEqual(['quota_exhausted']); expect(r.evaluations.b!.reasons).toEqual(['user_limit']);
    expect(bestCombination([a, b], ctx({ usage: (id) => (id === 'a' ? used('a') : { userTotal: 0, userToday: 0, totalUsed: 0 }) })).picked).toEqual(['b']);
  });
  it('同じ割引なら枚数の少ない組み合わせ。重複 id は例外。候補が 12 枚を超えても動く', () => {
    expect(bestCombination([{ id: 'a', kind: 'fixed', value: 100 }, { id: 'b', kind: 'fixed', value: 100, exclusiveGroup: 'g' }, { id: 'c', kind: 'fixed', value: 100, exclusiveGroup: 'g' }], ctx()).discount).toBe(200);
    expect(() => bestCombination([pct({ id: 'a' }), pct({ id: 'a' })], ctx())).toThrow(/duplicate/);
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, kind: 'fixed' as const, value: 10 + i }));
    expect(bestCombination(many, ctx()).picked.length).toBe(12);
  });
});
