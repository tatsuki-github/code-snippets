import { describe, expect, it } from 'vitest';
import { DepreciationError, decliningBalance, decliningRate, straightLine, straightRate } from './depreciation';

describe('depreciation', () => {
  it('償却率: 定額法 1/5=0.2、200% 定率法 2/5=0.4・2/7=0.286・2/6=0.333', () => {
    expect(straightRate(5)).toBe(0.2);
    expect(decliningRate(5)).toBe(0.4);
    expect(decliningRate(7)).toBe(0.286);
    expect(decliningRate(6)).toBe(0.333);
    expect(decliningRate(10, 2.5)).toBe(0.25);
  });
  it('定額法: 100 万円・5 年 → 毎年 200,000（取得価額 × 0.2）、最終年は 1 円を残して 199,999', () => {
    const rows = straightLine({ cost: 1_000_000, usefulLife: 5 });
    expect(rows.map((r) => r.depreciation)).toEqual([200000, 200000, 200000, 200000, 199999]);
    expect(rows.at(-1)!.bookValue).toBe(1);
    expect(rows.reduce((s, r) => s + r.depreciation, 0)).toBe(999_999);
  });
  it('定額法: 初年度が 4 か月なら月割り（200,000 × 4/12 = 66,666）。残りは 6 年目へ', () => {
    const rows = straightLine({ cost: 1_000_000, usefulLife: 5, firstYearMonths: 4 });
    expect(rows[0]!.depreciation).toBe(66666);
    expect(rows.at(-1)!.bookValue).toBe(1);
    expect(rows.reduce((s, r) => s + r.depreciation, 0)).toBe(999_999);
  });
  it('定率法 200%: 100 万円・5 年・保証率 0.108 → 400,000 / 240,000 / 144,000 / 108,000（改定）/ 107,999', () => {
    const rows = decliningBalance({ cost: 1_000_000, usefulLife: 5, guaranteeRate: 0.108 });
    expect(rows.map((r) => r.depreciation)).toEqual([400000, 240000, 144000, 108000, 107999]);
    expect(rows.map((r) => r.method)).toEqual(['declining', 'declining', 'declining', 'revised', 'revised']);
    expect(rows.at(-1)!.bookValue).toBe(1);
  });
  it('定率法 200%: 耐用年数 10 年・保証率 0.06552 は 7 年目に改定償却率 0.25 へ切り替わる', () => {
    const rows = decliningBalance({ cost: 10_000_000, usefulLife: 10, guaranteeRate: 0.06552 });
    expect(rows.findIndex((r) => r.method === 'revised') + 1).toBe(7);
    expect(rows[0]!.depreciation).toBe(2_000_000);
    expect(rows.length).toBe(10);
    expect(rows.at(-1)!.bookValue).toBe(1);
    expect(rows.reduce((s, r) => s + r.depreciation, 0)).toBe(9_999_999);
  });
  it('定率法: 初年度の月割り（6 か月）。合計は常に取得価額 - 1 円', () => {
    const rows = decliningBalance({ cost: 3_000_000, usefulLife: 6, guaranteeRate: 0.09911, firstYearMonths: 6 });
    expect(rows[0]!.depreciation).toBe(Math.floor((Math.floor(3_000_000 * 0.333) * 6) / 12));
    expect(rows.reduce((s, r) => s + r.depreciation, 0)).toBe(2_999_999);
    expect(rows.every((r) => r.depreciation >= 0)).toBe(true);
  });
  it('どんな条件でも帳簿価額は単調に減り、最後は 1 円', () => {
    for (const cost of [2, 3, 99, 10_000, 123_456_789]) {
      for (const life of [2, 3, 4, 8, 15, 47]) {
        for (const rows of [straightLine({ cost, usefulLife: life }), decliningBalance({ cost, usefulLife: life, guaranteeRate: 0.05 })]) {
          expect(rows.at(-1)!.bookValue).toBe(1);
          expect(rows.reduce((s, r) => s + r.depreciation, 0)).toBe(cost - 1);
          expect(rows.every((r) => r.depreciation >= 0)).toBe(true);
        }
      }
    }
  });
  it('不正な入力は例外', () => {
    expect(() => straightLine({ cost: 1, usefulLife: 5 })).toThrow(DepreciationError);
    expect(() => straightLine({ cost: 1000.5, usefulLife: 5 })).toThrow(DepreciationError);
    expect(() => straightLine({ cost: 1000, usefulLife: 1 })).toThrow(DepreciationError);
    expect(() => straightLine({ cost: 1000, usefulLife: 5, firstYearMonths: 13 })).toThrow(DepreciationError);
    expect(() => decliningBalance({ cost: 1000, usefulLife: 5, guaranteeRate: 0 })).toThrow(DepreciationError);
  });
});
