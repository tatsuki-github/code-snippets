import { describe, expect, it } from 'vitest';
import { RefundError, partialRefund } from './partialRefund';

const order = {
  lines: [{ id: 'pen', unitPrice: 1100, qty: 2, taxRate: 10 as const }, { id: 'tea', unitPrice: 540, qty: 1, taxRate: 8 as const }],
  couponDiscount: 274, pointsUsed: 100, shipping: 500,
};
// 手計算: 小計 2,740。値引き 274 → ペン 220・茶 54。値引き後 1,980 / 486。ポイント 100 → ペン 100×1980/2466 = 80.29 → 80、茶 19.7 → 20

describe('partialRefund', () => {
  it('全部返品すると、商品代金 - 値引き - ポイント + 送料 に一致（2,740 - 274 - 100 + 500 = 2,866）', () => {
    const r = partialRefund(order, [{ id: 'pen', qty: 2 }, { id: 'tea', qty: 1 }], { refundShipping: true });
    expect(r.points).toBe(100);
    expect(r.cash).toBe(2740 - 274 - 100 + 500);
  });
  it('ペン 1 本: 値引き 110 → 990、ポイント 40 → 現金 950', () => {
    const r = partialRefund(order, [{ id: 'pen', qty: 1 }]);
    expect(r.lines[0]).toEqual({ id: 'pen', qty: 1, amount: 990, points: 40, cash: 950 });
    expect(r).toMatchObject({ cash: 950, points: 40, shipping: 0 });
    expect(r.taxIncluded[10]).toBe(Math.floor((950 * 10) / 110));
  });
  it('2 回に分けて返品しても、合計は全返品と一致する（端数が漏れない）', () => {
    const a = partialRefund(order, [{ id: 'pen', qty: 1 }]);
    const b = partialRefund(order, [{ id: 'pen', qty: 1, alreadyReturned: 1 }]);
    const all = partialRefund(order, [{ id: 'pen', qty: 2 }]);
    expect(a.cash + b.cash).toBe(all.cash);
    expect(a.points + b.points).toBe(all.points);
  });
  it('どんな端数でも「現金 + ポイント」は返品した行の値引き後の合計', () => {
    const o = { lines: [{ id: 'x', unitPrice: 333, qty: 3, taxRate: 10 as const }, { id: 'y', unitPrice: 107, qty: 7, taxRate: 8 as const }], couponDiscount: 101, pointsUsed: 77 };
    const parts = [1, 2, 3].map((n, k) => partialRefund(o, [{ id: 'x', qty: 1, alreadyReturned: k }]));
    const rest = partialRefund(o, [{ id: 'y', qty: 7 }]);
    const sum = parts.reduce((s, p) => s + p.cash + p.points, 0) + rest.cash + rest.points;
    expect(sum).toBe(333 * 3 + 107 * 7 - 101);
    expect(parts.reduce((s, p) => s + p.points, 0) + rest.points).toBe(77);
  });
  it('不正な指定は例外', () => {
    expect(() => partialRefund(order, [{ id: 'zzz', qty: 1 }])).toThrow(RefundError);
    expect(() => partialRefund(order, [{ id: 'pen', qty: 3 }])).toThrow(RefundError);
    expect(() => partialRefund(order, [{ id: 'pen', qty: 2, alreadyReturned: 1 }])).toThrow(RefundError);
    expect(() => partialRefund(order, [{ id: 'pen', qty: 0 }])).toThrow(RefundError);
    expect(() => partialRefund({ ...order, couponDiscount: 3000 }, [{ id: 'pen', qty: 1 }])).toThrow(RefundError);
  });
});
