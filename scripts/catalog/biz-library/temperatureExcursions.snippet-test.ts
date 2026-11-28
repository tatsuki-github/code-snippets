import { describe, expect, it } from 'vitest';
import { findExcursions, growingDegreeDays, meanKineticTemperature } from './temperatureExcursions';

const min = 60_000;
const log = [{ t: 0, temp: 5 }, { t: 30 * min, temp: 9.5 }, { t: 50 * min, temp: 4 }, { t: 55 * min, temp: 9 }, { t: 58 * min, temp: 5 }];

describe('temperatureExcursions', () => {
  it('逸脱区間: 30〜50 分（20 分・最高 9.5）と 55〜58 分（3 分）。短いものは minDuration で除く', () => {
    expect(findExcursions(log, { min: 2, max: 8 })).toEqual([
      { start: 30 * min, end: 50 * min, durationMs: 20 * min, peak: 9.5, kind: 'high' },
      { start: 55 * min, end: 58 * min, durationMs: 3 * min, peak: 9, kind: 'high' },
    ]);
    expect(findExcursions(log, { min: 2, max: 8 }, { minDurationMs: 10 * min })).toHaveLength(1);
  });
  it('境界ちょうどは許容内。下限側の逸脱は low で最低値が peak', () => {
    expect(findExcursions([{ t: 0, temp: 8 }, { t: 10, temp: 2 }, { t: 20, temp: 5 }], { min: 2, max: 8 })).toEqual([]);
    const r = findExcursions([{ t: 0, temp: 5 }, { t: 10, temp: 1 }, { t: 20, temp: 0 }, { t: 30, temp: 5 }], { min: 2, max: 8 });
    expect(r).toEqual([{ start: 10, end: 30, durationMs: 20, peak: 0, kind: 'low' }]);
  });
  it('最後の記録で逸脱中なら endAt まで続いたとみなす。高→低へ直接変わると別の区間', () => {
    expect(findExcursions([{ t: 0, temp: 5 }, { t: 10, temp: 9 }], { max: 8 }, { endAt: 100 })).toEqual([{ start: 10, end: 100, durationMs: 90, peak: 9, kind: 'high' }]);
    const r = findExcursions([{ t: 0, temp: 9 }, { t: 10, temp: 1 }, { t: 20, temp: 5 }], { min: 2, max: 8 });
    expect(r.map((x) => x.kind)).toEqual(['high', 'low']);
  });
  it('記録の並びが不正・空なら例外/空', () => {
    expect(() => findExcursions([{ t: 5, temp: 1 }, { t: 5, temp: 2 }], { max: 8 })).toThrow(RangeError);
    expect(() => findExcursions([{ t: 0, temp: Number.NaN }], { max: 8 })).toThrow(RangeError);
    expect(findExcursions([], { max: 8 })).toEqual([]);
  });
  it('MKT: 一定温度ならその温度。変動があれば単純平均より高い', () => {
    expect(meanKineticTemperature([5, 5, 5])).toBeCloseTo(5, 6);
    expect(meanKineticTemperature([20])).toBeCloseTo(20, 6);
    const mkt = meanKineticTemperature([5, 5, 5, 25]);
    expect(mkt).toBeGreaterThan(10);
    expect(mkt).toBeLessThan(25);
    expect(() => meanKineticTemperature([])).toThrow(RangeError);
  });
  it('積算温度: (22 + 12)/2 - 10 = 7、(25 + 14)/2 - 10 = 9.5。到達日は累計がしきい値以上になった最初の日', () => {
    const days = [{ date: '5/1', tmax: 22, tmin: 12 }, { date: '5/2', tmax: 25, tmin: 14 }, { date: '5/3', tmax: 20, tmin: 8 }];
    const g = growingDegreeDays(days, 10, { threshold: 20 }); // 7 → 16.5 → 21.5 で 3 日目に到達
    expect(g.daily.map((d) => d.gdd)).toEqual([7, 9.5, 5]); // 3 日目は最低 8 を基準 10 に切り上げ: (20+10)/2-10 = 5
    expect(g.total).toBe(21.5);
    expect(g.reachedOn).toBe('5/3');
    expect(growingDegreeDays(days, 10, { threshold: 15 }).reachedOn).toBe('5/2');
    expect(growingDegreeDays(days, 10, { threshold: 100 }).reachedOn).toBeNull();
  });
  it('基準を下回る日は 0。上限を超える気温は頭打ち', () => {
    expect(growingDegreeDays([{ date: 'a', tmax: 8, tmin: 2 }], 10).total).toBe(0);
    // 上限 30、最高 40 → 30、最低 20: (30 + 20)/2 - 10 = 15
    expect(growingDegreeDays([{ date: 'a', tmax: 40, tmin: 20 }], 10, { upper: 30 }).total).toBe(15);
    expect(() => growingDegreeDays([{ date: 'a', tmax: 1, tmin: 5 }], 0)).toThrow(RangeError);
  });
});
