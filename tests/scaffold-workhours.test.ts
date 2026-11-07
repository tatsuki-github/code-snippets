import { describe, expect, it } from 'vitest';
import { allowedNext, applyWeeklyLimit, buildShifts, calcShift, closingPeriod, nightMinutesIn, summarizePeriod, type Punch } from '../scripts/catalog/scaffold-library/workHours';

const t = (s: string) => new Date(`${s}+09:00`);
const P = (kind: Punch['kind'], s: string): Punch => ({ kind, at: t(s) });
const day = (date: string, from: string, to: string, extra: Punch[] = []) => [P('in', `${date}T${from}:00`), ...extra, P('out', `${date}T${to}:00`)];

describe('勤務の組み立て', () => {
  it('出勤→休憩→退勤、休憩なしの自動控除', () => {
    const [s] = buildShifts([...day('2030-03-04', '09:00', '18:00', [P('break_start', '2030-03-04T12:00:00'), P('break_end', '2030-03-04T13:00:00')])]);
    expect(calcShift(s!)).toMatchObject({ workMinutes: 480, breakMinutes: 60, overtimeMinutes: 0, nightMinutes: 0 });
    const [a] = buildShifts(day('2030-03-04', '09:00', '18:00'));
    expect(calcShift(a!, { breakMinutes: 60 })).toMatchObject({ workMinutes: 480, breakMinutes: 60 });
    expect(calcShift(a!, { breakMinutes: 60 }).issues).toEqual([]);
  });
  it('退勤漏れは end=null の勤務になり集計されず、issue が付く', () => {
    const shifts = buildShifts([P('in', '2030-03-04T09:00:00'), P('in', '2030-03-05T09:00:00'), P('out', '2030-03-05T18:00:00')]);
    expect(shifts).toHaveLength(2);
    expect(calcShift(shifts[0]!)).toMatchObject({ workMinutes: 0, issues: ['missing_out'] });
    expect(calcShift(shifts[1]!).workMinutes).toBe(480);
  });
  it('孤立した退勤・休憩を握りつぶさず報告する', () => {
    const shifts = buildShifts([P('out', '2030-03-04T09:00:00'), P('break_start', '2030-03-04T10:00:00')]);
    expect(shifts.flatMap((s) => s.issues).sort()).toEqual(['orphan_break', 'orphan_out']);
  });
  it('次に打刻できる種別', () => {
    expect(allowedNext([])).toEqual(['in']);
    expect(allowedNext([P('in', '2030-03-04T09:00:00')])).toEqual(['break_start', 'out']);
    expect(allowedNext([P('in', '2030-03-04T09:00:00'), P('break_start', '2030-03-04T12:00:00')])).toEqual(['break_end']);
    expect(allowedNext(day('2030-03-04', '09:00', '18:00'))).toEqual(['in']);
  });
});

describe('残業・深夜・法定休日', () => {
  it('1日8時間超は法定外残業、深夜帯は日をまたいでも数える', () => {
    const [s] = buildShifts(day('2030-03-04', '13:00', '23:30', [P('break_start', '2030-03-04T18:00:00'), P('break_end', '2030-03-04T18:45:00')]));
    const r = calcShift(s!);
    expect(r).toMatchObject({ workMinutes: 585, overtimeMinutes: 105, nightMinutes: 90 });
    const [n] = buildShifts([P('in', '2030-03-04T22:00:00'), P('out', '2030-03-05T07:00:00')]);
    expect(calcShift(n!, { breakMinutes: 60 })).toMatchObject({ workDate: '2030-03-04', workMinutes: 480, nightMinutes: 420, overtimeMinutes: 0 });
  });
  it('深夜帯の休憩は深夜から除く', () => {
    const [s] = buildShifts([P('in', '2030-03-04T21:00:00'), P('break_start', '2030-03-04T23:00:00'), P('break_end', '2030-03-05T00:00:00'), P('out', '2030-03-05T02:00:00')]);
    expect(calcShift(s!)).toMatchObject({ workMinutes: 240, nightMinutes: 180 });
  });
  it('法定休日（日曜）の労働は残業ではなく法定休日労働', () => {
    const [s] = buildShifts(day('2030-03-03', '09:00', '19:00')); // 2030-03-03 は日曜
    expect(calcShift(s!, { breakMinutes: 60 })).toMatchObject({ workMinutes: 540, legalHolidayMinutes: 540, overtimeMinutes: 0 });
    expect(calcShift(s!, { breakMinutes: 60, legalHolidayWeekday: -1 })).toMatchObject({ legalHolidayMinutes: 0, overtimeMinutes: 60 });
  });
  it('丸め: 出勤は切り上げ、退勤は切り捨て（単位 15 分）', () => {
    const [s] = buildShifts(day('2030-03-04', '08:50', '17:10'));
    expect(calcShift(s!, { roundUnitMin: 15, breakMinutes: 0 }).workMinutes).toBe(8 * 60 + 60 - 60 + 0); // 09:00〜17:00 = 480
    expect(calcShift(s!, { breakMinutes: 0 }).workMinutes).toBe(500);
  });
  it('休憩が法定下限に満たなければ警告', () => {
    const [s] = buildShifts(day('2030-03-04', '09:00', '19:00', [P('break_start', '2030-03-04T12:00:00'), P('break_end', '2030-03-04T12:30:00')]));
    expect(calcShift(s!).issues).toContain('break_short');
  });
});

describe('週40時間・月60時間', () => {
  it('1日8時間×6日 = 週48時間 → 6日目が週40時間超の残業になる', () => {
    const days = ['04', '05', '06', '07', '08', '09'].flatMap((d) => buildShifts(day(`2030-03-${d}`, '09:00', '18:00'))).map((s) => calcShift(s, { breakMinutes: 60 }));
    const r = applyWeeklyLimit(days);
    expect(r.map((x) => x.overtimeMinutes)).toEqual([0, 0, 0, 0, 0, 480]);
    expect(summarizePeriod(r, '2030-03-04', '2030-03-10')).toMatchObject({ workDays: 6, workMinutes: 2880, overtimeMinutes: 480 });
  });
  it('日の残業と週の残業を二重に数えない', () => {
    const days = ['04', '05', '06', '07', '08'].flatMap((d) => buildShifts(day(`2030-03-${d}`, '09:00', '19:00'))).map((s) => calcShift(s, { breakMinutes: 60 })); // 9h × 5
    expect(summarizePeriod(applyWeeklyLimit(days), '2030-03-04', '2030-03-10').overtimeMinutes).toBe(300); // 日 60 分 × 5 のみ（週は 40h ちょうど）
  });
  it('60時間超は別枠で集計', () => {
    const days = Array.from({ length: 20 }, (_, i) => buildShifts(day(`2030-03-${String(4 + i + Math.floor(i / 5) * 2).padStart(2, '0')}`, '09:00', '22:00'))[0]!).map((s) => calcShift(s, { breakMinutes: 60 }));
    const sum = summarizePeriod(applyWeeklyLimit(days), '2030-03-01', '2030-03-31');
    expect(sum.overtimeMinutes).toBe(20 * 240);
    expect(sum.overtimeOver60Minutes).toBe(20 * 240 - 3600);
  });
});

describe('締め日と深夜計算', () => {
  it('月末締め・20日締め・2月', () => {
    expect(closingPeriod('2030-03', 0)).toEqual({ from: '2030-03-01', to: '2030-03-31' });
    expect(closingPeriod('2030-03', 20)).toEqual({ from: '2030-02-21', to: '2030-03-20' });
    expect(closingPeriod('2030-01', 20)).toEqual({ from: '2029-12-21', to: '2030-01-20' });
    expect(closingPeriod('2030-02', 28)).toEqual({ from: '2030-01-29', to: '2030-02-28' }); // 1月の締め日(28日)の翌日から。1/29〜1/31 が期間から漏れない
    expect(() => closingPeriod('2030-13', 0)).toThrow();
  });
  it('nightMinutesIn の境界', () => {
    expect(nightMinutesIn(t('2030-03-04T04:00:00'), t('2030-03-04T06:00:00'))).toBe(60);
    expect(nightMinutesIn(t('2030-03-04T10:00:00'), t('2030-03-04T21:59:00'))).toBe(0);
    expect(nightMinutesIn(t('2030-03-04T21:00:00'), t('2030-03-05T06:00:00'))).toBe(420);
  });
});
