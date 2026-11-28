import { describe, expect, it } from 'vitest';
import { addMonths, balance, fiveDayDuty, grantDays, grantSchedule } from './paidLeave';

const full = { hireDate: '2024-04-01', weeklyDays: 5, weeklyHours: 40 };

describe('paidLeave', () => {
  it('通常の労働者: 10・11・12・14・16・18・20 日（6.5 年以上は 20 日のまま）', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 20].map((s) => grantDays(s, full))).toEqual([10, 11, 12, 14, 16, 18, 20, 20, 20]);
  });
  it('比例付与: 週 4・3・2・1 日（週 30 時間未満）', () => {
    const w = (d: number) => ({ weeklyDays: d, weeklyHours: 20 });
    expect([0, 1, 2, 3, 4, 5, 6].map((s) => grantDays(s, w(4)))).toEqual([7, 8, 9, 10, 12, 13, 15]);
    expect([0, 3, 6].map((s) => grantDays(s, w(3)))).toEqual([5, 8, 11]);
    expect([0, 6].map((s) => grantDays(s, w(2)))).toEqual([3, 7]);
    expect([0, 6].map((s) => grantDays(s, w(1)))).toEqual([1, 3]);
  });
  it('週 4 日でも週 30 時間以上、週 5 日以上は通常の付与', () => {
    expect(grantDays(0, { weeklyDays: 4, weeklyHours: 32 })).toBe(10);
    expect(grantDays(0, { weeklyDays: 5, weeklyHours: 20 })).toBe(10);
  });
  it('付与日は 6 か月後から 1 年ごと。asOf までの付与と次回', () => {
    const r = grantSchedule(full, '2026-11-29');
    expect(r.grants.map((g) => [g.date, g.days, g.expiresOn])).toEqual([
      ['2024-10-01', 10, '2026-10-01'], ['2025-10-01', 11, '2027-10-01'], ['2026-10-01', 12, '2028-10-01'],
    ]);
    expect(r.next).toEqual({ date: '2027-10-01', days: 14 });
    expect(grantSchedule(full, '2024-09-30').grants).toEqual([]); // 付与日の前日
    expect(grantSchedule(full, '2024-10-01').grants).toHaveLength(1); // 付与日当日
  });
  it('月末入社の応当日は月末に丸める（8/31 入社 → 2/28）', () => {
    expect(addMonths('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonths('2027-08-31', 6)).toBe('2028-02-29');
    expect(addMonths('2026-12-15', 6)).toBe('2027-06-15');
  });
  it('出勤率 8 割未満の回は付与しない', () => {
    const r = grantSchedule(full, '2026-11-29', { attendedEnough: (d) => d !== '2025-10-01' });
    expect(r.grants.map((g) => g.date)).toEqual(['2024-10-01', '2026-10-01']);
  });
  it('年 5 日の義務: 10 日以上の付与が対象。期限は 1 年後、期限 90 日前から時季指定が必要', () => {
    const g = { date: '2026-10-01', days: 12, expiresOn: '2028-10-01', step: 2 };
    expect(fiveDayDuty(g, 2, '2027-01-01')).toMatchObject({ applies: true, deadline: '2027-10-01', remaining: 3, needsDesignation: false, overdue: false });
    expect(fiveDayDuty(g, 2, '2027-07-03').needsDesignation).toBe(true); // 期限の 90 日前
    expect(fiveDayDuty(g, 2, '2027-07-02').needsDesignation).toBe(false);
    expect(fiveDayDuty(g, 5, '2027-09-30')).toMatchObject({ remaining: 0, needsDesignation: false, overdue: false });
    expect(fiveDayDuty(g, 4, '2027-10-02')).toMatchObject({ remaining: 1, overdue: true });
    expect(fiveDayDuty({ ...g, days: 9 }, 0, '2027-10-02')).toMatchObject({ applies: false, remaining: 0, overdue: false });
  });
  it('残日数: 古い付与から消化し、2 年で失効する', () => {
    const { grants } = grantSchedule(full, '2026-11-29'); // 10 日(2024-10)・11 日(2025-10)・12 日(2026-10)
    // 2025-02-10 に 3 日 → 2024 分が 7 日に。2026-11-01 に 2 日 → 有効なのは 2025 分(11)・2026 分(12)。古い 2025 分から → 9 日
    // 2024 分の残り 7 日は 2026-10-01 に失効。asOf 時点の残 = 9 + 12 = 21
    expect(balance(grants, [{ date: '2025-02-10', days: 3 }, { date: '2026-11-01', days: 2 }], '2026-11-29')).toBe(21);
    expect(balance(grants, [], '2026-11-29')).toBe(11 + 12); // 2024 分は失効済み
    expect(balance(grants, [], '2026-09-30')).toBe(10 + 11); // 2026-10-01 付与の前
    expect(balance(grants, [{ date: '2027-01-01', days: 5 }], '2026-11-29')).toBe(23); // asOf より後の取得は数えない
  });
  it('不正な入力は例外', () => {
    expect(() => grantSchedule({ ...full, hireDate: '2024-02-30' }, '2026-01-01')).toThrow(RangeError);
    expect(() => grantSchedule(full, '2026/01/01')).toThrow(RangeError);
    expect(() => grantDays(0, { weeklyDays: 0, weeklyHours: 10 })).toThrow(RangeError);
  });
});
