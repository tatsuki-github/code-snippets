import { describe, expect, it } from 'vitest';
import { classifyFlaky, compareRuns, passAtK, wilsonInterval } from '../scripts/catalog/biz-library/testStats';

describe('wilsonInterval', () => {
  it('よく知られた値: 8/10 は約 0.49〜0.94、0/10 の上限は約 0.28、10/10 の下限は約 0.72', () => {
    const a = wilsonInterval(8, 10);
    expect(a.rate).toBe(0.8);
    expect(a.lower).toBeCloseTo(0.4902, 3);
    expect(a.upper).toBeCloseTo(0.9433, 3);
    expect(wilsonInterval(0, 10)).toMatchObject({ rate: 0, lower: 0 });
    expect(wilsonInterval(0, 10).upper).toBeCloseTo(0.2775, 3);
    expect(wilsonInterval(10, 10).lower).toBeCloseTo(0.7225, 3);
    expect(wilsonInterval(10, 10).upper).toBe(1);
  });
  it('試行が増えると幅が狭まる。範囲は 0〜1 を外れない。z を変えられる', () => {
    const w = (n: number) => { const r = wilsonInterval(Math.round(n * 0.8), n); return r.upper - r.lower; };
    expect(w(1000)).toBeLessThan(w(100));
    expect(w(100)).toBeLessThan(w(10));
    for (const [s, n] of [[0, 1], [1, 1], [0, 3], [3, 3]] as const) { const r = wilsonInterval(s, n); expect(r.lower).toBeGreaterThanOrEqual(0); expect(r.upper).toBeLessThanOrEqual(1); }
    expect(wilsonInterval(8, 10, 2.576).lower).toBeLessThan(wilsonInterval(8, 10).lower);
  });
  it('異常系', () => {
    expect(() => wilsonInterval(1, 0)).toThrow(RangeError);
    expect(() => wilsonInterval(11, 10)).toThrow(RangeError);
    expect(() => wilsonInterval(-1, 10)).toThrow(RangeError);
    expect(() => wilsonInterval(1.5, 10)).toThrow(RangeError);
    expect(() => wilsonInterval(1, 10, 0)).toThrow(RangeError);
  });
});

describe('passAtK', () => {
  it('pass@1 は正解率。pass@k = 1 − C(n−c, k) / C(n, k)', () => {
    expect(passAtK(10, 3, 1)).toBeCloseTo(0.3, 12);
    expect(passAtK(10, 3, 5)).toBeCloseTo(1 - 21 / 252, 12); // C(7,5) = 21, C(10,5) = 252
    expect(passAtK(10, 0, 5)).toBe(0);
    expect(passAtK(10, 10, 1)).toBe(1);
    expect(passAtK(10, 6, 5)).toBe(1); // 外れが 4 つしかないので 5 回試せば必ず当たる
    expect(passAtK(5, 2, 5)).toBe(1);
  });
  it('大きな n でも桁あふれしない。k が増えると単調に増える', () => {
    const v = passAtK(2000, 100, 50);
    expect(v).toBeGreaterThan(0.9);
    expect(v).toBeLessThanOrEqual(1);
    const xs = [1, 2, 5, 10, 20].map((k) => passAtK(100, 10, k));
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });
  it('異常系', () => {
    expect(() => passAtK(0, 0, 1)).toThrow(RangeError);
    expect(() => passAtK(10, 11, 1)).toThrow(RangeError);
    expect(() => passAtK(10, 3, 0)).toThrow(RangeError);
    expect(() => passAtK(10, 3, 11)).toThrow(RangeError);
    expect(() => passAtK(10, 3.5, 1)).toThrow(RangeError);
  });
});

describe('classifyFlaky', () => {
  it('安定して成功／失敗／不安定', () => {
    expect(classifyFlaky([true, true, true])).toEqual({ passes: 3, n: 3, rate: 1, kind: 'stable_pass' });
    expect(classifyFlaky([false, false])).toMatchObject({ kind: 'stable_fail', rate: 0 });
    expect(classifyFlaky([true, false, true, true])).toMatchObject({ kind: 'flaky', passes: 3, rate: 0.75 });
    expect(classifyFlaky([true]).kind).toBe('stable_pass');
    expect(() => classifyFlaky([])).toThrow(RangeError);
  });
});

describe('compareRuns', () => {
  const mk = (n: number, fn: (i: number) => boolean) => Array.from({ length: n }, (_, i) => fn(i));
  it('McNemar の正確検定: 悪化 10・改善 2 は p ≈ 0.0386(有意)、悪化 5・改善 2 は有意でない', () => {
    const base = mk(40, () => true);
    const cand = mk(40, (i) => i >= 10); // 10 問が悪化
    const mix = compareRuns([...base, false, false], [...cand, true, true]);
    expect(mix).toMatchObject({ regressed: 10, improved: 2, bothPass: 30, bothFail: 0 });
    expect(mix.pValue).toBeCloseTo((2 * (1 + 12 + 66)) / 4096, 10);
    expect(mix.verdict).toBe('regression');
    const small = compareRuns([...mk(10, () => true), false, false], [...mk(5, () => false), ...mk(5, () => true), true, true]);
    expect(small).toMatchObject({ regressed: 5, improved: 2, verdict: 'no_change' });
    expect(small.pValue).toBeCloseTo((2 * (1 + 7 + 21)) / 128, 10); // n = 7、少ないほうが 2 → P(X ≤ 2) = 29/128 の 2 倍
  });
  it('改善の判定・差がなければ p = 1', () => {
    const base = mk(30, () => false);
    expect(compareRuns(base, mk(30, () => true)).verdict).toBe('improvement');
    const same = compareRuns(mk(20, (i) => i % 2 === 0), mk(20, (i) => i % 2 === 0));
    expect(same).toMatchObject({ regressed: 0, improved: 0, pValue: 1, verdict: 'no_change' });
  });
  it('問題数が多くても安定(1 万件)。alpha を厳しくすると有意でなくなる', () => {
    const base = mk(10000, () => true);
    const cand = mk(10000, (i) => i >= 120); // 120 問悪化、改善 0
    expect(compareRuns(base, cand).verdict).toBe('regression');
    expect(compareRuns(base, cand).pValue).toBeLessThan(1e-30);
    const mix = compareRuns([...mk(40, () => true), false, false], [...mk(40, (i) => i >= 10), true, true], 0.01);
    expect(mix.verdict).toBe('no_change');
  });
  it('異常系', () => {
    expect(() => compareRuns([true], [true, false])).toThrow(RangeError);
    expect(() => compareRuns([], [])).toThrow(RangeError);
    expect(() => compareRuns([true], [true], 0)).toThrow(RangeError);
    expect(() => compareRuns([true], [true], 1)).toThrow(RangeError);
  });
});
