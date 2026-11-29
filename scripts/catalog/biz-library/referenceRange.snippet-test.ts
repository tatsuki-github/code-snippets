import { describe, expect, it } from 'vitest';
import { RangeError2, deviation, flagValue, pickRange, summarizeFlags } from './referenceRange';

const r = { low: 10, high: 20, criticalLow: 5, criticalHigh: 30 };

describe('referenceRange', () => {
  it('境界ちょうどは正常。範囲外は低値・高値', () => {
    expect([10, 15, 20].map((v) => flagValue(v, r))).toEqual(['normal', 'normal', 'normal']);
    expect(flagValue(9.99, r)).toBe('low');
    expect(flagValue(20.01, r)).toBe('high');
  });
  it('要注意（パニック値）は境界を含み、低値・高値より優先', () => {
    expect(flagValue(5, r)).toBe('critical-low');
    expect(flagValue(5.01, r)).toBe('low');
    expect(flagValue(30, r)).toBe('critical-high');
    expect(flagValue(29.99, r)).toBe('high');
  });
  it('片側だけの範囲（上限のみ・下限のみ）', () => {
    expect(flagValue(1000, { high: 200 })).toBe('high');
    expect(flagValue(-5, { high: 200 })).toBe('normal');
    expect(flagValue(1, { low: 3 })).toBe('low');
    expect(flagValue(1, {})).toBe('normal');
  });
  it('ずれ: 範囲外の分と割合', () => {
    expect(deviation(25, r)).toEqual({ amount: 5, ratio: 0.25 });
    expect(deviation(8, r)).toEqual({ amount: -2, ratio: -0.2 });
    expect(deviation(15, r)).toEqual({ amount: 0, ratio: 0 });
    expect(deviation(1, { high: 0 })).toEqual({ amount: 1, ratio: null });
  });
  const rules = [
    { range: { low: 1, high: 2 } },
    { sex: 'M' as const, range: { low: 3, high: 4 } },
    { sex: 'M' as const, minAge: 65, range: { low: 5, high: 6 } },
    { sex: 'F' as const, maxAge: 12, range: { low: 7, high: 8 } },
  ];
  it('範囲の選択: 具体的な条件（性別 + 年齢）を優先。条件に当たらなければ共通の範囲', () => {
    expect(pickRange(rules, { sex: 'M', age: 70 })!.range.low).toBe(5);
    expect(pickRange(rules, { sex: 'M', age: 30 })!.range.low).toBe(3);
    expect(pickRange(rules, { sex: 'F', age: 8 })!.range.low).toBe(7);
    expect(pickRange(rules, { sex: 'F', age: 40 })!.range.low).toBe(1);
    expect(pickRange(rules, {})!.range.low).toBe(1); // 性別・年齢が不明なら共通
    expect(pickRange([{ sex: 'M', range: { low: 1 } }], { sex: 'F' })).toBeNull();
  });
  it('単位が違う範囲は選ばない', () => {
    const u = [{ unit: 'mg/dL', range: { high: 100 } }, { unit: 'mmol/L', range: { high: 5.5 } }];
    expect(pickRange(u, {}, 'mmol/L')!.range.high).toBe(5.5);
    expect(pickRange(u, {}, 'g/L')).toBeNull();
  });
  it('要約と不正な入力', () => {
    expect(summarizeFlags([{ name: 'A', flag: 'normal' }, { name: 'B', flag: 'high' }, { name: 'C', flag: 'critical-low' }])).toEqual({ abnormal: 2, critical: ['C'] });
    expect(() => flagValue(Number.NaN, r)).toThrow(RangeError2);
    expect(() => flagValue(1, { low: 5, high: 1 })).toThrow(RangeError2);
  });
});
