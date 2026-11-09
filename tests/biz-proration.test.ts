import { describe, expect, it } from 'vitest';
import { checkEndDate, earliestEndDate, prorate, splitByMonth } from '../scripts/catalog/biz-library/proration';

describe('proration', () => {
  it('splitByMonth: 月ごとに分け、丸ごとの月を full にする。年・閏年をまたぐ', () => {
    expect(splitByMonth('2027-12-20', '2028-03-01').map((s) => [s.month, s.days, s.daysInMonth, s.full])).toEqual([
      ['2027-12', 12, 31, false], ['2028-01', 31, 31, true], ['2028-02', 29, 29, true], ['2028-03', 1, 31, false],
    ]);
    expect(splitByMonth('2026-11-02', '2026-11-01')).toEqual([]);
    expect(splitByMonth('2026-11-01', '2026-11-01')[0]).toMatchObject({ days: 1, full: false });
  });
  it('暦日数で日割り(切り捨て)。丸ごとの月は月額', () => {
    const r = prorate(16_500, '2026-11-10', '2026-12-31');
    expect(r.lines.map((l) => l.amount)).toEqual([11_550, 16_500]);
    expect(r.total).toBe(28_050);
    expect(prorate(10_000, '2026-11-01', '2026-11-30').total).toBe(10_000);
    expect(prorate(10_000, '2026-01-01', '2026-01-01').total).toBe(322); // 10000/31 = 322.58
    expect(prorate(10_000, '2026-01-01', '2026-01-01', { rounding: 'round' }).total).toBe(323);
  });
  it('30 日割り: 2 月の 14 日は 14/30、31 日の月の 30 日分以上は満額', () => {
    expect(prorate(16_500, '2027-02-15', '2027-02-28', { basis: 'thirty' }).total).toBe(7_700);
    expect(prorate(16_500, '2027-02-15', '2027-02-28').total).toBe(8_250); // 暦日なら 14/28
    expect(prorate(30_000, '2026-12-02', '2026-12-31', { basis: 'thirty' }).total).toBe(30_000);
    expect(prorate(30_000, '2026-12-03', '2026-12-31', { basis: 'thirty' }).total).toBe(29_000);
  });
  it('不正な入力は例外', () => {
    expect(() => prorate(-1, '2026-11-01', '2026-11-30')).toThrow(RangeError);
    expect(() => prorate(1.5, '2026-11-01', '2026-11-30')).toThrow(RangeError);
    expect(() => prorate(100, '2026-02-30', '2026-03-01')).toThrow(RangeError);
  });
  it('earliestEndDate: 1 か月前予告・月末解約', () => {
    const o = { noticeMonths: 1, monthEnd: true };
    expect(earliestEndDate('2026-11-10', o)).toBe('2026-12-31');
    expect(earliestEndDate('2026-11-01', o)).toBe('2026-11-30');
    expect(earliestEndDate('2026-11-02', o)).toBe('2026-12-31');
    expect(earliestEndDate('2027-01-31', o)).toBe('2027-02-28'); // 2/28 の前日 2/27 → 2 月末
    expect(earliestEndDate('2026-11-10', { noticeDays: 30 })).toBe('2026-12-09');
    expect(earliestEndDate('2026-11-10', { noticeDays: 0 })).toBe('2026-11-10');
    expect(() => earliestEndDate('2026-11-10', {})).toThrow(RangeError);
    expect(() => earliestEndDate('2026-11-10', { noticeDays: 1, noticeMonths: 1 })).toThrow(RangeError);
  });
  it('checkEndDate: 早すぎる・月末でない', () => {
    const o = { noticeMonths: 1, monthEnd: true };
    expect(checkEndDate('2026-11-10', '2026-11-30', o)).toEqual({ ok: false, reason: 'too_early', earliest: '2026-12-31' });
    expect(checkEndDate('2026-11-10', '2027-01-15', o)).toEqual({ ok: false, reason: 'not_month_end', earliest: '2026-12-31' });
    expect(checkEndDate('2026-11-10', '2027-01-31', o)).toEqual({ ok: true });
  });
});
