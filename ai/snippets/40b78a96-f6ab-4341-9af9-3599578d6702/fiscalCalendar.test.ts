import { describe, expect, it } from 'vitest';
import { fiscalLabel, fiscalQuarter, fiscalYear, fiscalYearRange, isoWeek, isoWeekStart, quarterRange } from './fiscalCalendar';

describe('fiscalCalendar', () => {
  it('4 月始まり: 3/31 は前年度、4/1 から新年度', () => {
    expect(fiscalYear('2027-03-31')).toBe(2026);
    expect(fiscalYear('2026-04-01')).toBe(2026);
    expect(fiscalYear('2026-03-31')).toBe(2025);
    expect(fiscalYear('2026-12-31')).toBe(2026);
  });
  it('1 月始まりは暦年と同じ。10 月始まり・7 月始まり', () => {
    expect(fiscalYear('2026-12-31', 1)).toBe(2026);
    expect(fiscalYear('2026-09-30', 10)).toBe(2025);
    expect(fiscalYear('2026-10-01', 10)).toBe(2026);
    expect(fiscalYear('2026-06-30', 7)).toBe(2025);
  });
  it('四半期: 4〜6 月が第 1、1〜3 月が第 4。年度内の月番号', () => {
    expect(fiscalQuarter('2026-04-15')).toEqual({ fiscalYear: 2026, quarter: 1, monthInYear: 1 });
    expect(fiscalQuarter('2026-06-30').quarter).toBe(1);
    expect(fiscalQuarter('2026-07-01').quarter).toBe(2);
    expect(fiscalQuarter('2027-01-01')).toEqual({ fiscalYear: 2026, quarter: 4, monthInYear: 10 });
    expect(fiscalQuarter('2027-03-31')).toEqual({ fiscalYear: 2026, quarter: 4, monthInYear: 12 });
    expect(fiscalQuarter('2026-11-29', 10)).toEqual({ fiscalYear: 2026, quarter: 1, monthInYear: 2 });
    expect(fiscalLabel('2027-02-10')).toBe('2026年度 第4四半期');
  });
  it('年度の範囲（うるう年の 2 月末・1 月始まり・10 月始まり）', () => {
    expect(fiscalYearRange(2026)).toEqual({ start: '2026-04-01', end: '2027-03-31' });
    expect(fiscalYearRange(2027)).toEqual({ start: '2027-04-01', end: '2028-03-31' });
    expect(fiscalYearRange(2026, 1)).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(fiscalYearRange(2026, 10)).toEqual({ start: '2026-10-01', end: '2027-09-30' });
    expect(fiscalYearRange(2027, 3)).toEqual({ start: '2027-03-01', end: '2028-02-29' });
  });
  it('四半期の範囲: 年度をまたぐ第 3・第 4', () => {
    expect(quarterRange(2026, 1)).toEqual({ start: '2026-04-01', end: '2026-06-30' });
    expect(quarterRange(2026, 3)).toEqual({ start: '2026-10-01', end: '2026-12-31' });
    expect(quarterRange(2026, 4)).toEqual({ start: '2027-01-01', end: '2027-03-31' });
    expect(quarterRange(2027, 4, 4)).toEqual({ start: '2028-01-01', end: '2028-03-31' });
    expect(quarterRange(2026, 2, 10)).toEqual({ start: '2027-01-01', end: '2027-03-31' });
  });
  it('範囲の中の日付は、その年度・四半期に属する（往復）', () => {
    for (const sm of [1, 4, 7, 10]) for (const q of [1, 2, 3, 4] as const) {
      const r = quarterRange(2026, q, sm);
      for (const d of [r.start, r.end]) expect(fiscalQuarter(d, sm)).toMatchObject({ fiscalYear: 2026, quarter: q });
    }
  });
  it('ISO 週: 2026-01-01(木) は第 1 週、2024-12-30(月) は 2025 年第 1 週、2021-01-03(日) は 2020 年第 53 週', () => {
    expect(isoWeek('2026-01-01')).toEqual({ year: 2026, week: 1, weekday: 4 });
    expect(isoWeek('2024-12-30')).toEqual({ year: 2025, week: 1, weekday: 1 });
    expect(isoWeek('2021-01-03')).toEqual({ year: 2020, week: 53, weekday: 7 });
    expect(isoWeek('2026-12-31')).toEqual({ year: 2026, week: 53, weekday: 4 });
    expect(isoWeek('2026-06-15').week).toBe(25);
  });
  it('ISO 週の月曜日', () => {
    expect(isoWeekStart(2026, 1)).toBe('2025-12-29');
    expect(isoWeekStart(2025, 1)).toBe('2024-12-30');
    expect(isoWeekStart(2020, 53)).toBe('2020-12-28');
    expect(isoWeek(isoWeekStart(2026, 30))).toMatchObject({ year: 2026, week: 30, weekday: 1 });
  });
  it('不正な入力は例外', () => {
    expect(() => fiscalYear('2026-02-30')).toThrow(RangeError);
    expect(() => fiscalYear('2026/04/01')).toThrow(RangeError);
    expect(() => fiscalYear('2026-04-01', 13)).toThrow(RangeError);
    expect(() => quarterRange(2026, 5 as 4)).toThrow(RangeError);
  });
});
