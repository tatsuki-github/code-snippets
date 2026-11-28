import { describe, expect, it } from 'vitest';
import { breakEven, marginOfSafety, varianceAnalysis } from './budgetVariance';

describe('budgetVariance', () => {
  const lines = [
    { account: '売上高', kind: 'revenue' as const, budget: 10_000_000, actual: 9_200_000 },
    { account: '広告費', kind: 'cost' as const, budget: 1_000_000, actual: 1_400_000 },
    { account: '人件費', kind: 'cost' as const, budget: 4_000_000, actual: 3_950_000 },
    { account: '雑費', kind: 'cost' as const, budget: 0, actual: 0 },
  ];
  it('差額は実績 - 予算。収益は減ると不利、費用は増えると不利', () => {
    const { rows } = varianceAnalysis(lines);
    const by = Object.fromEntries(rows.map((r) => [r.account, r]));
    expect(by['売上高']).toMatchObject({ variance: -800_000, favorable: false, material: false }); // -8% は 10% 未満
    expect(by['広告費']).toMatchObject({ variance: 400_000, favorable: false, material: true }); // +40%
    expect(by['人件費']).toMatchObject({ variance: -50_000, favorable: true, material: false });
    expect(by['売上高']!.rate).toBeCloseTo(-0.08, 10);
    expect(by['雑費']).toMatchObject({ favorable: null, rate: null, material: false });
  });
  it('営業利益の差異: 実績 3,850,000 - 予算 5,000,000 = -1,150,000', () => {
    expect(varianceAnalysis(lines).operatingProfit).toEqual({ budget: 5_000_000, actual: 3_850_000, variance: -1_150_000 });
  });
  it('予算 0 で実績があれば率は null だが重要扱い。金額のしきい値と both', () => {
    const l = [{ account: '新規', kind: 'cost' as const, budget: 0, actual: 100 }];
    expect(varianceAnalysis(l).rows[0]).toMatchObject({ rate: null, material: true });
    const r = varianceAnalysis(lines, { rateThreshold: 0.5, amountThreshold: 700_000 }).rows;
    expect(r.filter((x) => x.material).map((x) => x.account)).toEqual(['売上高']); // 率は届かず金額で
    const both = varianceAnalysis(lines, { rateThreshold: 0.1, amountThreshold: 500_000, both: true }).rows;
    expect(both.filter((x) => x.material).map((x) => x.account)).toEqual([]); // 広告費は 40% だが 40 万円 < 50 万円
  });
  it('重複科目・数値でない金額は例外', () => {
    expect(() => varianceAnalysis([lines[0]!, lines[0]!])).toThrow();
    expect(() => varianceAnalysis([{ account: 'x', kind: 'cost', budget: Number.NaN, actual: 1 }])).toThrow();
  });
  it('損益分岐点: 固定費 60 万・単価 3,000・変動費 1,200 → 334 個、売上 100 万円（手計算 600000/1800=333.3）', () => {
    const b = breakEven({ fixedCost: 600_000, price: 3000, variableCost: 1200 });
    expect(b).toMatchObject({ feasible: true, unitMargin: 1800, breakEvenUnits: 334 });
    if (b.feasible) {
      expect(b.marginRate).toBeCloseTo(0.6, 10);
      expect(b.breakEvenSales).toBeCloseTo(1_000_000, 4);
      expect(marginOfSafety(1_500_000, b.breakEvenSales)).toBeCloseTo(1 / 3, 6);
    }
  });
  it('ぴったり割り切れるときは切り上げない。目標利益を足せる', () => {
    expect(breakEven({ fixedCost: 360_000, price: 3000, variableCost: 1200 })).toMatchObject({ breakEvenUnits: 200 });
    expect(breakEven({ fixedCost: 360_000, price: 3000, variableCost: 1200, targetProfit: 180_000 })).toMatchObject({ breakEvenUnits: 300 });
  });
  it('単価が変動費以下なら成立しない。入力の不正は例外', () => {
    expect(breakEven({ fixedCost: 1, price: 100, variableCost: 100 })).toMatchObject({ feasible: false });
    expect(() => breakEven({ fixedCost: 1, price: 0, variableCost: 0 })).toThrow();
    expect(() => breakEven({ fixedCost: -1, price: 1, variableCost: 0 })).toThrow();
    expect(marginOfSafety(0, 10)).toBeNull();
  });
});
