import { describe, expect, it } from 'vitest';
import { ExperimentError, assignVariant, chiSquareSf, normalCdf, normalQuantile, requiredSampleSize, srmCheck, zTestProportions } from './abExperiment';

const two = [{ name: 'a', weight: 1 }, { name: 'b', weight: 1 }];

describe('abExperiment', () => {
  it('割り付けは決定的で、実験キーが違えば別の割り付けになる', () => {
    expect(assignVariant('u1', 'exp', two)).toBe(assignVariant('u1', 'exp', two));
    const same = Array.from({ length: 200 }, (_, i) => assignVariant(`u${i}`, 'exp1', two) === assignVariant(`u${i}`, 'exp2', two)).filter(Boolean).length;
    expect(same).toBeGreaterThan(60);
    expect(same).toBeLessThan(140);
  });
  it('連番 ID でも重みどおりに近い比率になる（50/50 と 90/10）', () => {
    const count = (w: number[]) => {
      const c = { a: 0, b: 0 };
      for (let i = 0; i < 20000; i++) c[assignVariant(String(i), 'k', [{ name: 'a', weight: w[0]! }, { name: 'b', weight: w[1]! }]) as 'a' | 'b']++;
      return c;
    };
    expect(count([1, 1]).a / 20000).toBeGreaterThan(0.48);
    expect(count([1, 1]).a / 20000).toBeLessThan(0.52);
    expect(count([9, 1]).b / 20000).toBeGreaterThan(0.09);
    expect(count([9, 1]).b / 20000).toBeLessThan(0.11);
    expect(srmCheck([count([1, 1]).a, 20000 - count([1, 1]).a], [1, 1]).mismatch).toBe(false);
  });
  it('重み 0 の群には割り付けない。不正な設定は例外', () => {
    for (let i = 0; i < 200; i++) expect(assignVariant(String(i), 'k', [{ name: 'a', weight: 0 }, { name: 'b', weight: 1 }])).toBe('b');
    expect(() => assignVariant('', 'k', two)).toThrow(ExperimentError);
    expect(() => assignVariant('u', 'k', [{ name: 'a', weight: 1 }])).toThrow(ExperimentError);
    expect(() => assignVariant('u', 'k', [{ name: 'a', weight: 0 }, { name: 'b', weight: 0 }])).toThrow(ExperimentError);
    expect(() => assignVariant('u', 'k', [{ name: 'a', weight: 1 }, { name: 'a', weight: 1 }])).toThrow(ExperimentError);
    expect(() => assignVariant('u', 'k', [{ name: 'a', weight: -1 }, { name: 'b', weight: 2 }])).toThrow(ExperimentError);
  });
  it('正規分布: 既知の値（Φ(1.96)≈0.975、分位点 0.975≈1.95996）', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 4);
    expect(normalQuantile(0.975)).toBeCloseTo(1.95996, 3);
    expect(normalQuantile(0.8)).toBeCloseTo(0.84162, 3);
    expect(() => normalQuantile(1)).toThrow(ExperimentError);
  });
  it('必要人数: 10%→12%、α5%・検出力80% は 1 群 3,838 人前後（手計算 7.849×0.1956/0.0004）', () => {
    const n = requiredSampleSize(0.1, 0.02);
    expect(n).toBeGreaterThanOrEqual(3836);
    expect(n).toBeLessThanOrEqual(3842);
    expect(requiredSampleSize(0.1, -0.02)).toBeGreaterThan(0);
    expect(() => requiredSampleSize(0.1, 0)).toThrow(ExperimentError);
    expect(() => requiredSampleSize(0.99, 0.02)).toThrow(ExperimentError);
  });
  it('2 群の検定: 10.0% vs 12.0%（各 5000 人）は有意、同率は有意でない', () => {
    // 手計算: 合算率 0.11、SE0 = sqrt(0.11×0.89×(2/5000)) = 0.006258、z = 0.02/0.006258 ≈ 3.196
    const r = zTestProportions({ visitors: 5000, conversions: 500 }, { visitors: 5000, conversions: 600 });
    expect(r.z).toBeCloseTo(3.196, 2);
    expect(r.pValue).toBeLessThan(0.002);
    expect(r.pValue).toBeGreaterThan(0.001);
    expect(r.significant).toBe(true);
    expect(r.relativeLift).toBeCloseTo(0.2, 6);
    expect(r.ci[0]).toBeGreaterThan(0);
    const same = zTestProportions({ visitors: 1000, conversions: 100 }, { visitors: 1000, conversions: 100 });
    expect(same.z).toBe(0);
    expect(same.significant).toBe(false);
  });
  it('成果が 0 件・全員成果でも NaN にならない。不正な人数は例外', () => {
    const r = zTestProportions({ visitors: 100, conversions: 0 }, { visitors: 100, conversions: 0 });
    expect(r.pValue).toBe(1);
    expect(r.relativeLift).toBeNull();
    expect(zTestProportions({ visitors: 10, conversions: 10 }, { visitors: 10, conversions: 10 }).pValue).toBe(1);
    expect(() => zTestProportions({ visitors: 0, conversions: 0 }, { visitors: 10, conversions: 1 })).toThrow(ExperimentError);
    expect(() => zTestProportions({ visitors: 10, conversions: 11 }, { visitors: 10, conversions: 1 })).toThrow(ExperimentError);
    expect(() => zTestProportions({ visitors: 10.5, conversions: 1 }, { visitors: 10, conversions: 1 })).toThrow(ExperimentError);
  });
  it('カイ二乗の上側確率: χ²(1)=3.841→0.05、χ²(2)=5.991→0.05、χ²(1)=10.83→0.001', () => {
    expect(chiSquareSf(3.841, 1)).toBeCloseTo(0.05, 3);
    expect(chiSquareSf(5.991, 2)).toBeCloseTo(0.05, 3);
    expect(chiSquareSf(10.828, 1)).toBeCloseTo(0.001, 4);
    expect(chiSquareSf(0, 3)).toBe(1);
  });
  it('SRM: 5030/4970 は正常、5500/4500 は偏り。3 群も扱う', () => {
    expect(srmCheck([5030, 4970], [1, 1]).mismatch).toBe(false);
    const bad = srmCheck([5500, 4500], [1, 1]);
    expect(bad.chi2).toBeCloseTo(100, 6);
    expect(bad.mismatch).toBe(true);
    expect(srmCheck([3400, 3300, 3300], [1, 1, 1]).df).toBe(2);
    expect(() => srmCheck([1], [1])).toThrow(ExperimentError);
    expect(() => srmCheck([0, 0], [1, 1])).toThrow(ExperimentError);
  });
});
