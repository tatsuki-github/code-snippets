import { describe, expect, it } from 'vitest';
import { CAP_BY_CATEGORY, copayment, manageCap, serviceCost } from '../scripts/catalog/biz-library/copayCap';

describe('serviceCost', () => {
  it('単位数 × 単価。端数は切り捨て。小数の単価で 1 円ずれない', () => {
    expect(serviceCost(18_200, 10.84)).toBe(197_288);
    expect(serviceCost(1000, 10)).toBe(10_000);
    expect(serviceCost(1, 10.84)).toBe(10); // 10.84 → 切り捨て
    expect(serviceCost(0, 10.84)).toBe(0);
    expect(serviceCost(100, 11.05)).toBe(1105); // 11.05 * 100 = 1105.0000000000002 のような誤差を避ける
    expect(serviceCost(3, 10.14)).toBe(30); // 30.42 → 30
  });
  it('不正な入力は例外: 負・小数の単位数、範囲外や 3 桁以上の単価', () => {
    expect(() => serviceCost(-1, 10)).toThrow();
    expect(() => serviceCost(1.5, 10)).toThrow();
    expect(() => serviceCost(1, 0.5)).toThrow();
    expect(() => serviceCost(1, 10.845)).toThrow(/2 decimals/);
    expect(() => serviceCost(1, NaN)).toThrow();
  });
});

describe('copayment', () => {
  it('1 割(端数切り捨て)と上限の小さいほう。給付費は残り', () => {
    expect(copayment(197_288, { cap: CAP_BY_CATEGORY.general1 })).toEqual({ total: 197_288, copay: 9300, benefit: 187_988, capped: 10_428 });
    expect(copayment(50_000, { cap: 9300 })).toEqual({ total: 50_000, copay: 5000, benefit: 45_000, capped: 0 });
    expect(copayment(12_345, { cap: 37_200 }).copay).toBe(1234); // 1234.5 → 1234
  });
  it('生活保護・低所得は上限 0、負担割合 0% も可。入力の誤りは例外', () => {
    expect(copayment(100_000, { cap: CAP_BY_CATEGORY.welfare })).toMatchObject({ copay: 0, benefit: 100_000, capped: 10_000 });
    expect(copayment(100_000, { cap: 9300, ratePct: 0 }).copay).toBe(0);
    expect(copayment(0, { cap: 9300 }).copay).toBe(0);
    expect(() => copayment(-1, { cap: 9300 })).toThrow();
    expect(() => copayment(100, { cap: -1 })).toThrow();
    expect(() => copayment(100, { cap: 1, ratePct: 101 })).toThrow();
  });
});

describe('manageCap', () => {
  const offices = [{ office: 'A', copay: 6000 }, { office: 'B', copay: 5000 }, { office: 'C', copay: 1000 }];
  it('合計が上限以内ならそのまま。超えるなら順に上限の残りまで', () => {
    expect(manageCap(offices, 12_000).results.map((r) => r.after)).toEqual([6000, 5000, 1000]);
    const r = manageCap(offices, 9300);
    expect(r.results.map((x) => [x.office, x.after, x.reduced])).toEqual([['A', 6000, 0], ['B', 3300, 1700], ['C', 0, 1000]]);
    expect(r.total).toBe(9300);
  });
  it('order で管理事業所を先頭にできる。合計は常に min(合計, 上限)', () => {
    const r = manageCap(offices, 9300, ['C', 'B', 'A']);
    expect(r.results.map((x) => x.after)).toEqual([3300, 5000, 1000]);
    for (const cap of [0, 1, 999, 7000, 12_000, 99_999]) expect(manageCap(offices, cap).total).toBe(Math.min(12_000, cap));
  });
  it('不正な入力は例外: 空・重複・順序の不足や未知の事業所', () => {
    expect(() => manageCap([], 9300)).toThrow();
    expect(() => manageCap([{ office: 'A', copay: 1 }, { office: 'A', copay: 1 }], 9300)).toThrow(/duplicate/);
    expect(() => manageCap(offices, 9300, ['A', 'B'])).toThrow(/order/);
    expect(() => manageCap(offices, 9300, ['A', 'B', 'Z'])).toThrow(/order/);
    expect(() => manageCap([{ office: 'A', copay: -1 }], 9300)).toThrow();
  });
});
