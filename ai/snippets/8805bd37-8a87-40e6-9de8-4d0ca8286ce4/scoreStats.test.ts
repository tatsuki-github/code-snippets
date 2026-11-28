import { describe, expect, it } from 'vitest';
import { deviationValue, judge, percentileRank, ranks, stats } from './scoreStats';

describe('scoreStats', () => {
  it('平均・標準偏差（母集団）。[40,50,60] は平均 50、σ = √(200/3) ≈ 8.165', () => {
    const s = stats([40, 50, 60]);
    expect(s.mean).toBe(50);
    expect(s.sd).toBeCloseTo(8.1650, 4);
    expect(stats([5])).toMatchObject({ mean: 5, sd: 0 });
  });
  it('偏差値: 60 点は 50 + 10×10/8.165 = 62.2、平均点は 50、全員同点は 50', () => {
    expect(deviationValue(60, [40, 50, 60])).toBe(62.2);
    expect(deviationValue(40, [40, 50, 60])).toBe(37.8);
    expect(deviationValue(50, [40, 50, 60])).toBe(50);
    expect(deviationValue(70, [70, 70, 70])).toBe(50);
    expect(deviationValue(60, [40, 50, 60], 2)).toBe(62.25);
  });
  it('順位は同点が同順位で、次が飛ぶ', () => {
    expect(ranks([90, 60, 60, 40])).toEqual([1, 2, 2, 4]);
    expect(ranks([5, 5, 5])).toEqual([1, 1, 1]);
  });
  it('パーセンタイル順位: 同点は半分', () => {
    expect(percentileRank(60, [40, 50, 60, 60, 90])).toBe(((2 + 1) / 5) * 100);
    expect(percentileRank(100, [1, 2, 3])).toBe(100);
    expect(percentileRank(0, [1, 2, 3])).toBe(0);
  });
  const subjects = [{ name: '国語', max: 100 }, { name: '数学', max: 100, weight: 2, minimum: 40 }];
  it('合否: 配点を考慮した 100 点換算（国語 70・数学 55 → (70 + 55×2)/3 = 60）', () => {
    const j = judge({ 国語: 70, 数学: 55 }, subjects, 60);
    expect(j).toMatchObject({ total: 125, maxTotal: 200, weighted: 60, passed: true, reasons: [] });
    expect(judge({ 国語: 70, 数学: 54 }, subjects, 60)).toMatchObject({ passed: false });
  });
  it('必須科目の最低点に届かなければ、合計が足りていても不合格（理由つき）', () => {
    const j = judge({ 国語: 100, 数学: 39 }, subjects, 50); // 換算 59.3 点でボーダーは超えている
    expect(j.passed).toBe(false);
    expect(j.reasons).toEqual(['数学 が最低点 40 に届いていません']);
  });
  it('満点の異なる科目は割合で換算する', () => {
    const j = judge({ a: 50, b: 100 }, [{ name: 'a', max: 50 }, { name: 'b', max: 200 }], 75);
    expect(j.weighted).toBe(75);
    expect(j.passed).toBe(true);
  });
  it('得点の欠落・範囲外・空の入力は例外', () => {
    expect(() => judge({ 国語: 70 }, subjects, 60)).toThrow('得点がありません');
    expect(() => judge({ 国語: 101, 数学: 1 }, subjects, 60)).toThrow('範囲外');
    expect(() => judge({ 国語: -1, 数学: 1 }, subjects, 60)).toThrow('範囲外');
    expect(() => stats([])).toThrow(RangeError);
    expect(() => stats([1, Number.NaN])).toThrow(RangeError);
  });
});
