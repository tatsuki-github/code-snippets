import { describe, expect, it } from 'vitest';
import { CartError, allocate, calcCart } from './cartTotals';

const items = [{ id: 'pen', unitPrice: 1100, qty: 2, taxRate: 10 as const }, { id: 'tea', unitPrice: 540, qty: 1, taxRate: 8 as const }];

describe('cartTotals', () => {
  it('按分: 合計は必ず一致し、端数は大きい剰余から', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(10, [3, 3, 4])).toEqual([3, 3, 4]);
    expect(allocate(0, [5, 5])).toEqual([0, 0]);
    expect(allocate(5, [0, 0])).toEqual([0, 0]);
    for (const [t, w] of [[7, [1, 2, 4]], [999, [333, 333, 334]], [1, [1, 1, 1, 1]]] as [number, number[]][]) expect(allocate(t, w).reduce((a, b) => a + b, 0)).toBe(t);
  });
  it('内税 + 10% クーポン + 送料: 手計算 2,740 → 値引き 274 → 2,466 + 送料 500 = 2,966', () => {
    const r = calcCart(items, { coupon: { type: 'percent', value: 10 }, shipping: { fee: 500, freeAtOrOver: 3000 } });
    expect(r).toMatchObject({ subtotal: 2740, discount: 274, shipping: 500, total: 2966, freeShippingRemaining: 534 });
    expect(r.lines.map((l) => l.net)).toEqual([1980, 486]);
    // 10%: (1980 + 500) × 10/110 = 225.45 → 225。8%: 486 × 8/108 = 36
    expect(r.taxByRate).toEqual([{ rate: 10, taxable: 2255, tax: 225 }, { rate: 8, taxable: 450, tax: 36 }]);
  });
  it('送料無料: 割引後の金額がしきい値以上のときだけ（ちょうどで無料）', () => {
    const one = [{ id: 'a', unitPrice: 3000, qty: 1, taxRate: 10 as const }];
    expect(calcCart(one, { shipping: { fee: 500, freeAtOrOver: 3000 } })).toMatchObject({ shipping: 0, total: 3000, freeShippingRemaining: 0 });
    expect(calcCart(one, { coupon: { type: 'fixed', value: 1 }, shipping: { fee: 500, freeAtOrOver: 3000 } })).toMatchObject({ shipping: 500, total: 3499, freeShippingRemaining: 1 });
  });
  it('割引は商品代金を超えない。割合クーポンの上限額', () => {
    expect(calcCart(items, { coupon: { type: 'fixed', value: 99999 } })).toMatchObject({ discount: 2740, total: 0 });
    expect(calcCart(items, { coupon: { type: 'percent', value: 50, maxDiscount: 300 } }).discount).toBe(300);
  });
  it('外税の価格: 税率ごとに 1 回だけ端数処理（行ごとに処理して足すより合計が正確）', () => {
    const r = calcCart([{ id: 'x', unitPrice: 1000, qty: 1, taxRate: 10 }], { pricesIncludeTax: false });
    expect(r).toMatchObject({ total: 1100, taxByRate: [{ rate: 10, taxable: 1000, tax: 100 }] });
    const many = calcCart([{ id: 'a', unitPrice: 99, qty: 1, taxRate: 10 }, { id: 'b', unitPrice: 99, qty: 1, taxRate: 10 }], { pricesIncludeTax: false });
    expect(many.taxByRate[0]).toEqual({ rate: 10, taxable: 198, tax: 19 }); // 行ごとなら 9 + 9 = 18。まとめて 19.8 → 19
    expect(many.total).toBe(217);
  });
  it('端数処理の方式を選べる', () => {
    const c = [{ id: 'a', unitPrice: 105, qty: 1, taxRate: 8 as const }]; // 税込 105 の 8%: 105 × 8/108 = 7.78
    expect(calcCart(c, { rounding: 'floor' }).taxByRate[0]!.tax).toBe(7);
    expect(calcCart(c, { rounding: 'round' }).taxByRate[0]!.tax).toBe(8);
    expect(calcCart(c, { rounding: 'ceil' }).taxByRate[0]!.tax).toBe(8);
  });
  it('総額は割引後の商品代金 + 送料（内税）。税の内訳の合計 = 課税対象 + 税 = 総額', () => {
    const r = calcCart(items, { coupon: { type: 'fixed', value: 333 }, shipping: { fee: 700 } });
    expect(r.total).toBe(2740 - 333 + 700);
    expect(r.taxByRate.reduce((s, t) => s + t.taxable + t.tax, 0)).toBe(r.total);
  });
  it('空のカート・不正な値は例外', () => {
    expect(() => calcCart([])).toThrow(CartError);
    expect(() => calcCart([{ id: 'a', unitPrice: -1, qty: 1, taxRate: 10 }])).toThrow(CartError);
    expect(() => calcCart([{ id: 'a', unitPrice: 1, qty: 0, taxRate: 10 }])).toThrow(CartError);
    expect(() => calcCart([{ id: 'a', unitPrice: 1, qty: 1, taxRate: 5 as 10 }])).toThrow(CartError);
    expect(() => calcCart(items, { coupon: { type: 'percent', value: 101 } })).toThrow(CartError);
  });
});
