import { describe, expect, it } from 'vitest';
import { allocate, hashSample, reservoirSample, seededRandom, stratifiedSample, weightedSample } from './sampling';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('reservoirSample', () => {
  it('件数が足りなければ全件、k 件なら重複なく読み込み順。seed で再現できる', () => {
    expect(reservoirSample(range(3), 5)).toEqual([0, 1, 2]);
    expect(reservoirSample(range(3), 0)).toEqual([]);
    const a = reservoirSample(range(10_000), 20, seededRandom(42));
    expect(a).toHaveLength(20);
    expect(new Set(a).size).toBe(20);
    expect([...a].sort((x, y) => x - y)).toEqual(a);
    expect(reservoirSample(range(10_000), 20, seededRandom(42))).toEqual(a);
    expect(() => reservoirSample(range(3), -1)).toThrow(RangeError);
  });
  it('どの要素もほぼ同じ確率で選ばれる（カイ二乗検定・有意水準 0.1%）', () => {
    const n = 20;
    const counts = new Array(n).fill(0);
    const rnd = seededRandom(7);
    const trials = 20_000;
    for (let t = 0; t < trials; t++) for (const x of reservoirSample(range(n), 5, rnd)) counts[x]++;
    const expected = (trials * 5) / n;
    const chi2 = counts.reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
    expect(chi2).toBeLessThan(43.82); // 自由度 19 の 99.9% 点
  });
});

describe('weightedSample', () => {
  it('重みに比例して選ばれ、重み 0 は選ばれない', () => {
    const rnd = seededRandom(3);
    let heavy = 0;
    for (let t = 0; t < 5000; t++) {
      const s = weightedSample(['heavy', 'light', 'zero'], 1, (x) => ({ heavy: 9, light: 1, zero: 0 })[x]!, rnd);
      expect(s).not.toContain('zero');
      if (s[0] === 'heavy') heavy++;
    }
    expect(heavy / 5000).toBeGreaterThan(0.88);
    expect(heavy / 5000).toBeLessThan(0.92);
    expect(weightedSample([1, 2], 5, () => NaN)).toEqual([]);
  });
});

describe('allocate / stratifiedSample', () => {
  it('最大剰余法で合計が total に一致し、最小件数と層の大きさを守る', () => {
    expect(allocate({ a: 600, b: 300, c: 100 }, { total: 10 })).toEqual({ a: 6, b: 3, c: 1 });
    expect(allocate({ a: 1, b: 1, c: 1 }, { total: 2 })).toEqual({ a: 1, b: 1, c: 0 });
    const r = allocate({ big: 9000, small: 3, mid: 997 }, { total: 100, minPerStratum: 5 });
    expect(Object.values(r).reduce((a, b) => a + b, 0)).toBe(100);
    expect(r.small).toBe(3);
    expect(r.mid).toBeGreaterThanOrEqual(5);
    expect(allocate({ a: 10, b: 2 }, { total: 8, allocation: 'equal' })).toEqual({ a: 6, b: 2 });
    expect(allocate({ a: 2, b: 2 }, { total: 100 })).toEqual({ a: 2, b: 2 });
  });
  it('層ごとに抽出し、再現できる', () => {
    const items = range(1000).map((i) => ({ i, g: i < 700 ? 'A' : i < 950 ? 'B' : 'C' }));
    const a = stratifiedSample(items, (x) => x.g, { total: 40, minPerStratum: 4, random: seededRandom(1) });
    expect(a.population).toEqual({ A: 700, B: 250, C: 50 });
    expect(a.sample).toHaveLength(40);
    expect(a.sample.filter((x) => x.g === 'C').length).toBe(a.allocation.C);
    expect(a.allocation.C).toBeGreaterThanOrEqual(4);
    expect(stratifiedSample(items, (x) => x.g, { total: 40, minPerStratum: 4, random: seededRandom(1) }).sample).toEqual(a.sample);
  });
});

describe('hashSample', () => {
  it('同じ ID は常に同じ結果で、割合はほぼ rate。salt で別の標本になり、rate を上げても外れない', () => {
    const ids = range(50_000).map((i) => `user-${i}`);
    const five = ids.filter((id) => hashSample(id, 0.05));
    expect(five.length / ids.length).toBeGreaterThan(0.045);
    expect(five.length / ids.length).toBeLessThan(0.055);
    expect(five.every((id) => hashSample(id, 0.1))).toBe(true);
    const salted = new Set(ids.filter((id) => hashSample(id, 0.05, 'x')));
    expect(five.filter((id) => salted.has(id)).length / five.length).toBeLessThan(0.15);
    expect([hashSample('a', 0), hashSample('a', 1)]).toEqual([false, true]);
  });
});
