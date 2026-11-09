import { describe, expect, it } from 'vitest';
import { collect, splitByItems, splitEven, splitWeighted } from '../scripts/catalog/biz-library/billSplit';

const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);
describe('splitEven / splitWeighted', () => {
  it('合計が必ず一致し、端数の 1 円は先頭(または末尾)から', () => {
    expect(splitEven(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitEven(10000, 3, { remainderTo: 'last' })).toEqual([3333, 3333, 3334]);
    expect(splitEven(10, 4)).toEqual([3, 3, 2, 2]);
    expect(splitEven(2, 5)).toEqual([1, 1, 0, 0, 0]);
    expect(splitEven(0, 3)).toEqual([0, 0, 0]);
    for (const total of [1, 7, 999, 123457]) for (const n of [1, 2, 3, 7, 13]) expect(sum(splitEven(total, n))).toBe(total);
  });
  it('重みつき: 3:2:1 と、割り切れない比でも合計一致・剰余の大きい順', () => {
    expect(splitWeighted(30000, [3, 2, 1])).toEqual([15000, 10000, 5000]);
    expect(splitWeighted(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(splitWeighted(10, [1.5, 1])).toEqual([6, 4]); // 6 : 4
    const r = splitWeighted(1001, [5, 3, 2]);
    expect(sum(r)).toBe(1001); expect(r).toEqual([501, 300, 200]); // 500.5, 300.3, 200.2 → 剰余 .5 の先頭へ
  });
  it('不正な入力は例外: 小数の合計・0 人・負の重み・NaN・多すぎる人数', () => {
    expect(() => splitEven(100.5, 3)).toThrow();
    expect(() => splitEven(100, 0)).toThrow();
    expect(() => splitEven(-1, 3)).toThrow();
    expect(() => splitWeighted(100, [1, 0])).toThrow();
    expect(() => splitWeighted(100, [1, NaN])).toThrow();
    expect(() => splitWeighted(100, [])).toThrow();
    expect(() => splitEven(100, 1001)).toThrow();
  });
});

describe('collect', () => {
  it('unit 円に切り上げ、余りは surplus。payer を指定すると差額を持って合計が一致する', () => {
    expect(collect([3334, 3333, 3333], { unit: 100 })).toEqual({ amounts: [3400, 3400, 3400], surplus: 200 });
    expect(collect([3334, 3333, 3333], { unit: 100, payer: 0 })).toEqual({ amounts: [3200, 3400, 3400], surplus: 0 });
    expect(collect([500, 500], { unit: 100 })).toEqual({ amounts: [500, 500], surplus: 0 });
    expect(collect([1, 2, 3])).toEqual({ amounts: [1, 2, 3], surplus: 0 });
  });
  it('切り上げが総額を超える(unit が大きすぎる)・payer の範囲外は例外', () => {
    expect(() => collect([1, 1, 1], { unit: 1000, payer: 0 })).toThrow(/超えます/);
    expect(() => collect([1, 1], { payer: 2 })).toThrow();
    expect(() => collect([1, 1], { unit: 0 })).toThrow();
  });
});

describe('splitByItems', () => {
  it('食べた人だけで割る。省略は全員。人ごとの合計 = 総額。端数の配り先は品目ごとにずれる', () => {
    const r = splitByItems([{ amount: 3000 }, { amount: 1500, eaters: ['A', 'B'] }, { amount: 1001, eaters: ['C'] }], ['A', 'B', 'C']);
    expect(r.shares).toEqual({ A: 1750, B: 1750, C: 2001 });
    expect(r.total).toBe(5501);
    const odd = splitByItems([{ amount: 1 }, { amount: 1 }, { amount: 1 }], ['A', 'B', 'C']);
    expect(odd.shares).toEqual({ A: 1, B: 1, C: 1 }); // 毎回 A に端数が行かない
    expect(sum(Object.values(splitByItems([{ amount: 100 }, { amount: 101 }, { amount: 7, eaters: ['B', 'C'] }], ['A', 'B', 'C']).shares))).toBe(208);
  });
  it('未知の人・重複・空の人数・小数の金額は例外。eaters の重複は 1 人として数える', () => {
    expect(() => splitByItems([{ amount: 100, eaters: ['Z'] }], ['A'])).toThrow(/unknown/);
    expect(() => splitByItems([], ['A', 'A'])).toThrow();
    expect(() => splitByItems([], [])).toThrow();
    expect(() => splitByItems([{ amount: 1.5 }], ['A'])).toThrow();
    expect(splitByItems([{ amount: 100, eaters: ['A', 'A', 'B'] }], ['A', 'B', 'C']).shares).toEqual({ A: 50, B: 50, C: 0 });
  });
});
