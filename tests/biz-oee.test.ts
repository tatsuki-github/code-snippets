import { describe, expect, it } from 'vitest';
import { calcOee, mergeIntervals, minutesOf, paretoLosses, plannedMinutes } from '../scripts/catalog/biz-library/oee';

const t = (hm: string) => `2026-11-09T${hm}:00+09:00`;
describe('mergeIntervals / plannedMinutes', () => {
  it('重なる・接する区間を 1 つに。稼働計画の外は切り取る。空の区間は捨てる', () => {
    const r = mergeIntervals([{ start: t('09:00'), end: t('09:30') }, { start: t('09:20'), end: t('10:00') }, { start: t('10:00'), end: t('10:10') }, { start: t('07:30'), end: t('08:30') }, { start: t('11:00'), end: t('11:00') }], { start: t('08:00'), end: t('17:00') });
    expect(minutesOf(r)).toBe(30 + 70); // 08:00-08:30(切り取り後) + 09:00-10:10
    expect(r).toHaveLength(2);
    expect(mergeIntervals([])).toEqual([]);
    expect(() => mergeIntervals([{ start: t('10:00'), end: t('09:00') }])).toThrow(/before/);
    expect(() => mergeIntervals([{ start: 'x', end: t('09:00') }])).toThrow(/invalid time/);
  });
  it('負荷時間 = 稼働計画 − 計画停止（計画の外にはみ出した分・重なりは数えない）', () => {
    expect(plannedMinutes({ start: t('08:00'), end: t('17:00') }, [{ start: t('12:00'), end: t('13:00') }])).toBe(480);
    expect(plannedMinutes({ start: t('08:00'), end: t('17:00') }, [{ start: t('12:00'), end: t('13:00') }, { start: t('12:30'), end: t('13:30') }, { start: t('16:30'), end: t('18:00') }])).toBe(540 - 90 - 30);
    expect(() => plannedMinutes({ start: t('17:00'), end: t('08:00') })).toThrow();
  });
});

describe('calcOee', () => {
  it('480 分・停止 60 分・理想 30 秒/個・700 個・良品 665: 稼働率 0.875 × 性能 0.8333 × 良品率 0.95', () => {
    const r = calcOee({ plannedMin: 480, downtimeMin: 60, idealCycleSec: 30, totalCount: 700, goodCount: 665 });
    expect(r).toMatchObject({ availability: 0.875, performance: 0.8333, quality: 0.95, oee: 0.6927, runMin: 420, performanceOver: false });
    expect(r.loss).toEqual({ availabilityMin: 60, performanceMin: 70, qualityMin: 17.5 }); // 理想 350 分 / 実稼働 420 分 / 良品分 332.5 分
  });
  it('性能稼働率が 1 を超えても cap せず performanceOver を立てる。生産 0 件・全停止でも 0 で返る', () => {
    const r = calcOee({ plannedMin: 60, downtimeMin: 0, idealCycleSec: 60, totalCount: 90, goodCount: 90 });
    expect(r.performance).toBe(1.5); expect(r.performanceOver).toBe(true); expect(r.oee).toBe(1.5);
    expect(calcOee({ plannedMin: 60, downtimeMin: 0, idealCycleSec: 60, totalCount: 0, goodCount: 0 })).toMatchObject({ performance: 0, quality: 0, oee: 0 });
    expect(calcOee({ plannedMin: 60, downtimeMin: 60, idealCycleSec: 60, totalCount: 0, goodCount: 0 })).toMatchObject({ availability: 0, performance: 0, oee: 0 });
  });
  it('不正な入力は例外: 負・NaN・停止が負荷時間超過・良品が総数超過・負荷時間 0', () => {
    const ok = { plannedMin: 480, downtimeMin: 0, idealCycleSec: 30, totalCount: 10, goodCount: 10 };
    for (const bad of [{ plannedMin: 0 }, { downtimeMin: 481 }, { goodCount: 11 }, { totalCount: -1 }, { idealCycleSec: 0 }, { plannedMin: NaN }]) expect(() => calcOee({ ...ok, ...bad }), JSON.stringify(bad)).toThrow();
  });
});

describe('paretoLosses', () => {
  it('理由別に合計して多い順、累積割合。同じ分数は理由名順', () => {
    const r = paretoLosses([{ reason: '段取り替え', minutes: 40 }, { reason: '故障', minutes: 60 }, { reason: '段取り替え', minutes: 20 }, { reason: '材料待ち', minutes: 20 }]);
    expect(r.map((x) => [x.reason, x.minutes, x.share, x.cumulative])).toEqual([['故障', 60, 0.4286, 0.4286], ['段取り替え', 60, 0.4286, 0.8571], ['材料待ち', 20, 0.1429, 1]]);
    expect(paretoLosses([])).toEqual([]); expect(paretoLosses([{ reason: 'a', minutes: 0 }])[0]).toMatchObject({ share: 0, cumulative: 0 });
    expect(() => paretoLosses([{ reason: 'a', minutes: -1 }])).toThrow();
  });
});
