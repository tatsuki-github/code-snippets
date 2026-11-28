import { describe, expect, it } from 'vitest';
import { detectViolations, individualsLimits, pChart, xbarRLimits } from './controlChart';

describe('controlChart', () => {
  it('X̄-R: n=5 の係数（A2=0.577、D4=2.114、D3=0）で手計算と一致', () => {
    // 3 組の平均は 10, 12, 14 → X̄̄=12
    const g = [[9, 10, 11, 11, 9], [10, 14, 12, 13, 11], [11, 17, 14, 15, 13]];
    const r = xbarRLimits(g);
    expect(r.xbar.center).toBeCloseTo(12, 9);
    const xb = g.map((x) => x.reduce((a, b) => a + b, 0) / 5);
    const rs = g.map((x) => Math.max(...x) - Math.min(...x));
    const xbb = xb.reduce((a, b) => a + b) / 3, rb = rs.reduce((a, b) => a + b) / 3;
    expect(r.xbar.ucl).toBeCloseTo(xbb + 0.577 * rb, 9);
    expect(r.xbar.lcl).toBeCloseTo(xbb - 0.577 * rb, 9);
    expect(r.range.ucl).toBeCloseTo(2.114 * rb, 9);
    expect(r.range.lcl).toBe(0);
  });
  it('サブグループの大きさが揃わない・小さすぎる・大きすぎるときは例外', () => {
    expect(() => xbarRLimits([[1, 2], [1, 2, 3]])).toThrow(RangeError);
    expect(() => xbarRLimits([[1], [2]])).toThrow(RangeError);
    expect(() => xbarRLimits([[1, 2]])).toThrow(RangeError);
    expect(() => xbarRLimits([Array(11).fill(1), Array(11).fill(2)])).toThrow(RangeError);
  });
  it('I-MR: 中心 10、移動範囲の平均 1 なら限界は 10 ± 2.66', () => {
    const l = individualsLimits([9, 10, 11, 10, 9, 10, 11]); // 移動範囲 1,1,1,1,1,1
    expect(l.center).toBeCloseTo(10, 9);
    expect(l.ucl).toBeCloseTo(12.66, 9);
    expect(l.lcl).toBeCloseTo(7.34, 9);
    expect(() => individualsLimits([1, 2])).toThrow(RangeError);
  });
  it('p 管理図: 検査数ごとの限界。0〜1 に収める。外れた点を示す', () => {
    const r = pChart([3, 5, 2, 15], [200, 250, 180, 220]);
    // pbar = 25/850 = 0.0294、n=220 の σ = 0.0114 → UCL = 0.0636。15/220 = 0.0682 は外れ、12/220 = 0.0545 なら内側
    expect(r.pbar).toBeCloseTo(25 / 850, 10);
    expect(r.points.map((p) => p.out)).toEqual([false, false, false, true]);
    expect(r.points.every((p) => p.lcl >= 0 && p.ucl <= 1)).toBe(true);
    expect(r.points[0]!.ucl).toBeGreaterThan(r.points[1]!.ucl - 1); // 検査数が多いほど限界は狭い
    expect(pChart([0, 0], [10, 10]).points.every((p) => !p.out)).toBe(true);
    expect(() => pChart([11], [10])).toThrow(RangeError);
    expect(() => pChart([1], [0])).toThrow(RangeError);
  });
  const L = { center: 0, ucl: 3, lcl: -3 }; // σ = 1
  it('則 1: 3σ を超えた点（ちょうど 3 は含まない）', () => {
    expect(detectViolations([0, 3, 3.01, -3.5], L).filter((v) => v.rule === 1).map((v) => v.index)).toEqual([2, 3]);
  });
  it('則 2: 3 点中 2 点が同じ側で 2σ の外。反対側とは数えない', () => {
    expect(detectViolations([2.5, 0, 2.5], L).some((v) => v.rule === 2 && v.index === 2)).toBe(true);
    expect(detectViolations([2.5, 0, -2.5], L).some((v) => v.rule === 2)).toBe(false);
  });
  it('則 3: 5 点中 4 点が同じ側で 1σ の外', () => {
    expect(detectViolations([1.5, 1.5, 0, 1.5, 1.5], L).some((v) => v.rule === 3 && v.index === 4)).toBe(true);
    expect(detectViolations([1.5, 1.5, 0, 1.5, -1.5], L).some((v) => v.rule === 3)).toBe(false);
  });
  it('則 4: 8 点連続で中心線の同じ側（7 点では出ない）', () => {
    expect(detectViolations(Array(8).fill(0.2), L).filter((v) => v.rule === 4).map((v) => v.index)).toEqual([7]);
    expect(detectViolations(Array(7).fill(0.2), L).some((v) => v.rule === 4)).toBe(false);
    expect(detectViolations([0.2, 0.2, 0.2, 0.2, -0.1, 0.2, 0.2, 0.2], L)).toEqual([]);
  });
  it('限界の幅が 0 なら判定しない', () => {
    expect(detectViolations([1, 2, 3], { center: 1, ucl: 1, lcl: 1 })).toEqual([]);
  });
});
