import { describe, expect, it } from 'vitest';
import { allocate, compareAllocation, fitCurve, marginalCpa, predict } from '../scripts/catalog/biz-library/channelMix';

const gen = (c: number, beta: number, spends: number[]) => spends.map((spend) => ({ spend, conv: c * spend ** beta }));
describe('fitCurve', () => {
  it('成果 = c × 出稿額^β のデータから c と β を復元(r2 ≈ 1)', () => {
    const k = fitCurve(gen(0.05, 0.5, [100_000, 200_000, 300_000, 400_000]));
    expect(k.beta).toBeCloseTo(0.5, 4); expect(k.c).toBeCloseTo(0.05, 4); expect(k).toMatchObject({ n: 4, fallback: false, r2: 1 });
    expect(predict(k, 250_000)).toBeCloseTo(0.05 * 250_000 ** 0.5, 3);
  });
  it('β は 0.2〜1 に収める(出稿額を増やすと成果が減るデータ・直線より急なデータでも)', () => {
    expect(fitCurve([{ spend: 100, conv: 10 }, { spend: 200, conv: 8 }, { spend: 400, conv: 5 }]).beta).toBe(0.2);
    expect(fitCurve(gen(0.0001, 1.6, [100, 200, 400, 800])).beta).toBe(1);
  });
  it('点が 3 つ未満・出稿額の幅が狭い・成果 0 だけのときは β を既定(0.7)に固定して c だけ求める(fallback)', () => {
    const k = fitCurve([{ spend: 100_000, conv: 10 }, { spend: 200_000, conv: 14 }]);
    expect(k).toMatchObject({ beta: 0.7, fallback: true, r2: null, n: 2 }); expect(k.c * 100_000 ** 0.7 + k.c * 200_000 ** 0.7).toBeCloseTo(24, 6);
    expect(fitCurve(gen(1, 0.5, [100, 105, 110, 115])).fallback).toBe(true);
    expect(fitCurve([{ spend: 0, conv: 0 }])).toMatchObject({ c: 0, fallback: true, n: 0 }); expect(fitCurve([])).toMatchObject({ c: 0, n: 0 });
    expect(fitCurve([{ spend: 1, conv: 1 }, { spend: 2, conv: 1.5 }], { defaultBeta: 0.5 }).beta).toBe(0.5);
  });
  it('不正な入力は例外: 負・NaN・β の範囲', () => {
    expect(() => fitCurve([{ spend: -1, conv: 1 }])).toThrow(); expect(() => fitCurve([{ spend: 1, conv: NaN }])).toThrow(); expect(() => fitCurve([], { minBeta: 0.9, maxBeta: 0.5 })).toThrow(); expect(() => fitCurve([], { defaultBeta: 1.5 })).toThrow();
    expect(() => predict({ c: 1, beta: 0.5 }, -1)).toThrow();
  });
});

describe('marginalCpa', () => {
  it('c=0.05, β=0.5 で出稿額 400,000 円: 1/(0.05×0.5×400000^-0.5) = 25,298 円。出稿額 0 は null', () => {
    expect(marginalCpa({ c: 0.05, beta: 0.5 }, 400_000)).toBe(25_298); expect(marginalCpa({ c: 0.05, beta: 0.5 }, 0)).toBeNull(); expect(marginalCpa({ c: 0, beta: 0.5 }, 100)).toBeNull();
    expect(marginalCpa({ c: 0.05, beta: 0.5 }, 1_600_000)).toBeGreaterThan(marginalCpa({ c: 0.05, beta: 0.5 }, 400_000)!); // 出稿額が増えると限界は悪化
  });
});

describe('allocate', () => {
  const A = { id: 'A', curve: { c: 0.05, beta: 0.5 } }; const B = { id: 'B', curve: { c: 0.03, beta: 0.5 } };
  it('限界の効率がそろう配分: 同じ β なら 出稿額の比は c の比の 2 乗((5/3)² = 2.78 倍)。合計は予算どおり', () => {
    const r = allocate([A, B], 1_000_000, { step: 1000 });
    expect(r.allocation.A! + r.allocation.B!).toBe(1_000_000);
    expect(r.allocation.A! / r.allocation.B!).toBeCloseTo((5 / 3) ** 2, 1); expect(r.allocation.A).toBeGreaterThan(730_000); expect(r.allocation.A).toBeLessThan(740_000);
    expect(Math.abs(r.marginalCpa.A! - r.marginalCpa.B!) / r.marginalCpa.A!).toBeLessThan(0.02);
    expect(r.expectedConv).toBeGreaterThan(predict(A.curve, 500_000) + predict(B.curve, 500_000)); // 半々より良い
  });
  it('下限を先に確保し、上限を超えない。上限で配れない分は余る(配分の合計が予算より少ない)', () => {
    const r = allocate([{ ...A, max: 300_000 }, { ...B, min: 200_000, max: 300_000 }], 1_000_000, { step: 10_000 });
    expect(r.allocation).toEqual({ A: 300_000, B: 300_000 });
    const m = allocate([{ ...A, min: 100_000 }, { ...B, min: 800_000 }], 1_000_000);
    expect(m.allocation.B).toBeGreaterThanOrEqual(800_000); expect(m.allocation.A! + m.allocation.B!).toBe(1_000_000);
  });
  it('予算 0・チャネルなし・端数(step 未満)・入力の誤り', () => {
    expect(allocate([A], 0).allocation).toEqual({ A: 0 }); expect(allocate([], 1000)).toEqual({ allocation: {}, expectedConv: 0, marginalCpa: {} });
    expect(allocate([A, B], 25_000, { step: 10_000 }).allocation.A! + allocate([A, B], 25_000, { step: 10_000 }).allocation.B!).toBe(25_000);
    expect(() => allocate([{ ...A, min: 600_000 }, { ...B, min: 600_000 }], 1_000_000)).toThrow(/minimums/); expect(() => allocate([A, A], 1000)).toThrow(/duplicate/);
    expect(() => allocate([{ ...A, min: 10, max: 5 }], 100)).toThrow(/invalid min/); expect(() => allocate([A], -1)).toThrow(); expect(() => allocate([A], 100, { step: 0 })).toThrow();
  });
});

describe('compareAllocation', () => {
  it('現状との差(増減のある媒体だけ)と、予測される成果の増減(%)', () => {
    const chs = [{ id: 'A', curve: { c: 0.05, beta: 0.5 } }, { id: 'B', curve: { c: 0.03, beta: 0.5 } }];
    const best = allocate(chs, 1_000_000, { step: 1000 }).allocation;
    const r = compareAllocation(chs, { A: 500_000, B: 500_000 }, best);
    expect(r.changes.map((x) => [x.id, x.diff > 0])).toEqual([['A', true], ['B', false]]); expect(r.upliftPct).toBeGreaterThan(0); expect(r.proposedConv).toBeGreaterThan(r.currentConv);
    expect(compareAllocation(chs, { A: 1, B: 1 }, { A: 1, B: 1 })).toMatchObject({ changes: [], upliftPct: 0 });
    expect(compareAllocation(chs, {}, { A: 100, B: 100 }).upliftPct).toBeNull();
  });
});
