import { describe, expect, it } from 'vitest';
import { bollinger, ema, macd, rsi, sma } from './technicalIndicators';

describe('technicalIndicators', () => {
  it('SMA: 先頭の period-1 個は null。[1,2,3,4,5] の 3 期間は 2,3,4', () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
    expect(sma([1, 2], 3)).toEqual([null, null]);
    expect(sma([5], 1)).toEqual([5]);
    expect(() => sma([1], 0)).toThrow(RangeError);
  });
  it('EMA: 初期値は最初の period 個の平均、k = 2/(period+1)。[1,2,3,4,5] の 3 期間: 2 → 3 → 4', () => {
    expect(ema([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]); // 直線なら遅れずに追従
    const e = ema([10, 10, 10, 20], 3);
    expect(e[2]).toBe(10);
    expect(e[3]).toBeCloseTo(20 * 0.5 + 10 * 0.5, 12); // k = 0.5
  });
  it('RSI: 上がり続けると 100、下がり続けると 0、変化なしは 50', () => {
    const up = rsi([1, 2, 3, 4, 5, 6], 3);
    expect(up.slice(0, 3)).toEqual([null, null, null]);
    expect(up.slice(3)).toEqual([100, 100, 100]);
    expect(rsi([6, 5, 4, 3, 2, 1], 3).slice(3)).toEqual([0, 0, 0]);
    expect(rsi([5, 5, 5, 5, 5], 3).slice(3)).toEqual([50, 50]);
    expect(rsi([1, 2], 14)).toEqual([null, null]);
  });
  it('RSI の手計算: [1,2,1,2,1] の 2 期間。最初: 上げ 1・下げ 1 → 平均 0.5/0.5 → 50。次: 上げ 1 → 平均上げ (0.5+1)/2 = 0.75、下げ 0.25 → RS 3 → 75', () => {
    const r = rsi([1, 2, 1, 2, 1], 2);
    expect(r[2]).toBe(50);
    expect(r[3]).toBe(75);
    expect(r[4]).toBeCloseTo(100 - 100 / (1 + 0.375 / 0.625), 10); // 下げ: 上げ平均 0.375・下げ平均 (0.25+1)/2 = 0.625
  });
  it('MACD: 直線の上昇では MACD > 0、ヒストグラムは先頭が null。fast >= slow は例外', () => {
    const v = Array.from({ length: 40 }, (_, i) => 100 + i);
    const m = macd(v);
    expect(m.macd[24]).toBeNull();
    expect(m.macd[25]).toBeGreaterThan(0);
    expect(m.signal[32]).toBeNull(); // シグナルは MACD の最初の値（25）から 9 個そろう 33 番目から
    expect(m.signal[33]).not.toBeNull();
    expect(m.histogram[31]).toBeNull();
    expect(m.histogram.at(-1)).not.toBeNull();
    expect(() => macd(v, 26, 12)).toThrow(RangeError);
  });
  it('ボリンジャー: 一定なら幅 0。[1,2,3] の 3 期間は 2 ± 2×√(2/3)', () => {
    const flat = bollinger([5, 5, 5, 5], 3);
    expect([flat.upper[2], flat.lower[2]]).toEqual([5, 5]);
    const b = bollinger([1, 2, 3], 3);
    expect(b.middle[2]).toBe(2);
    expect(b.upper[2]).toBeCloseTo(2 + 2 * Math.sqrt(2 / 3), 12);
    expect(b.lower[2]).toBeCloseTo(2 - 2 * Math.sqrt(2 / 3), 12);
    expect(b.upper.slice(0, 2)).toEqual([null, null]);
  });
});
