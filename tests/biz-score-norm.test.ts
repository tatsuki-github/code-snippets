import { describe, expect, it } from 'vitest';
import { band, deviationValue, isReliable, normalize, percentileRank, rankOf, stanine, stats } from '../scripts/catalog/biz-library/scoreNorm';

describe('scoreNorm', () => {
  it('stats: 母標準偏差と不偏標準偏差', () => {
    const s = stats([40, 50, 60, 70, 80]);
    expect(s).toMatchObject({ n: 5, mean: 60 });
    expect(s.sd).toBeCloseTo(Math.sqrt(200), 10);
    expect(s.sdSample).toBeCloseTo(Math.sqrt(250), 10);
    expect(stats([7])).toEqual({ n: 1, mean: 7, sd: 0, sdSample: 0 });
    expect(() => stats([])).toThrow(RangeError);
    expect(() => stats([1, NaN])).toThrow(RangeError);
    expect(() => stats([1, Infinity])).toThrow(RangeError);
  });
  it('偏差値: 平均は 50、1 標準偏差上は 60。標準偏差 0 は 50。桁数と四捨五入', () => {
    const st = { mean: 60, sd: 10 };
    expect(deviationValue(60, st)).toBe(50);
    expect(deviationValue(70, st)).toBe(60);
    expect(deviationValue(45, st)).toBe(35);
    expect(deviationValue(70, stats([40, 50, 60, 70, 80]))).toBe(57.1);
    expect(deviationValue(61, { mean: 60, sd: 3 }, 0)).toBe(53);
    expect(deviationValue(61.5, { mean: 60, sd: 3 }, 2)).toBe(55);
    expect(deviationValue(100, { mean: 50, sd: 0 })).toBe(50);
    expect(() => deviationValue(NaN, st)).toThrow(RangeError);
    expect(() => deviationValue(1, { mean: 1, sd: -1 })).toThrow(RangeError);
  });
  it('パーセンタイル順位: 同点は半分。全員同点でも 50', () => {
    expect(percentileRank([40, 50, 65, 65, 80], 65)).toBe(60); // (2 + 1) / 5
    expect(percentileRank([40, 50, 65, 65, 80], 80)).toBe(90);
    expect(percentileRank([40, 50, 65, 65, 80], 40)).toBe(10);
    expect(percentileRank([5, 5, 5, 5], 5)).toBe(50);
    expect(percentileRank([1, 2, 3], 0)).toBe(0);
    expect(percentileRank([1, 2, 3], 9)).toBe(100);
  });
  it('順位: 同点は同順位で次を飛ばす', () => {
    expect([80, 65, 65, 50, 40].map((s) => rankOf([40, 50, 65, 65, 80], s).rank)).toEqual([1, 2, 2, 4, 5]);
    expect(rankOf([1, 2, 3], 2)).toEqual({ rank: 2, of: 3 });
  });
  it('スタナイン: 境の値ちょうどは上の段階', () => {
    expect([0, 3.99, 4, 10.9, 11, 22.9, 23, 39.9, 40, 59.9, 60, 76.9, 77, 88.9, 89, 95.9, 96, 100].map(stanine)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9]);
    expect(() => stanine(-1)).toThrow(RangeError);
    expect(() => stanine(100.1)).toThrow(RangeError);
    expect(() => stanine(NaN)).toThrow(RangeError);
  });
  it('段階評価: 並びに依存せず、境は以上。最低は最後の段階', () => {
    const bands = [{ min: 70, label: 'A' }, { min: 0, label: 'C' }, { min: 60, label: 'B' }];
    expect([100, 70, 69.9, 60, 59.9, 0, -5].map((s) => band(s, bands).label)).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'C']);
    expect(() => band(1, [])).toThrow(RangeError);
  });
  it('normalize: 全員分。得点順・同点は id 順。結果が入力の順に左右されない', () => {
    const rows = [{ id: 'd', score: 40 }, { id: 'b', score: 65 }, { id: 'a', score: 80 }, { id: 'c', score: 65 }, { id: 'e', score: 50 }];
    const r = normalize(rows);
    expect(r.rows.map((x) => x.id)).toEqual(['a', 'b', 'c', 'e', 'd']);
    expect(r.rows[1]).toMatchObject({ id: 'b', rank: 2, percentile: 60, stanine: 6 });
    expect(r.rows[2]).toMatchObject({ id: 'c', rank: 2 });
    expect(normalize([...rows].reverse())).toEqual(r);
    expect(r.rows.reduce((s, x) => s + x.deviation, 0) / 5).toBeCloseTo(50, 0);
    // 同点の並びは tieBreak で変えられる(id が乱数のときに名前順にするなど)
    const names: Record<string, string> = { b: '2', c: '1' };
    expect(normalize(rows, { tieBreak: (x, y) => (names[x.id] ?? '9').localeCompare(names[y.id] ?? '9') }).rows.map((x) => x.id)).toEqual(['a', 'c', 'b', 'e', 'd']);
    expect(() => normalize([])).toThrow(RangeError);
  });
  it('isReliable: 既定 30 人', () => {
    expect(isReliable(29)).toBe(false);
    expect(isReliable(30)).toBe(true);
    expect(isReliable(5, 5)).toBe(true);
  });
});
