import { describe, expect, it } from 'vitest';
import { LIMITS, bindMinutes, checkContinuousDriving, checkDriverHours, type DayLog } from './driverHours';

const day = (date: string, start: string, end: string, drivingMin = 480, breakMin = 60): DayLog => ({ date, start, end, breakMin, drivingMin });
const rules = (r: ReturnType<typeof checkDriverHours>, level?: string) => r.findings.filter((f) => !level || f.level === level).map((f) => f.rule);

describe('driverHours', () => {
  it('拘束時間: 終業が始業より前なら翌日。06:00〜20:30 は 14.5 時間', () => {
    expect(bindMinutes(day('2026-04-01', '06:00', '20:30'))).toBe(870);
    expect(bindMinutes(day('2026-04-01', '22:00', '06:00'))).toBe(480);
  });
  it('1 日の拘束: 13 時間超は注意、15 時間超は違反。ちょうど 13 時間は問題なし', () => {
    expect(rules(checkDriverHours([day('2026-04-01', '06:00', '19:00')]))).toEqual([]);
    expect(rules(checkDriverHours([day('2026-04-01', '06:00', '19:01', 400)]), 'warning')).toEqual(['1日の拘束時間（13時間超）']);
    expect(rules(checkDriverHours([day('2026-04-01', '05:00', '20:01', 400)]), 'violation')).toEqual(['1日の拘束時間の上限']);
  });
  it('休息期間: 前日の終業から翌日の始業まで。9 時間未満は違反、11 時間未満は注意', () => {
    const a = checkDriverHours([day('2026-04-01', '07:00', '20:00'), day('2026-04-02', '05:00', '17:00')]); // 20:00 → 05:00 で休息 9 時間（拘束は 13 時間ちょうど）
    expect(a.daily[1]!.restBeforeMin).toBe(540);
    expect(rules(a, 'violation')).toEqual([]);
    expect(rules(a, 'warning')).toEqual(['休息期間（11時間未満）']);
    const b = checkDriverHours([day('2026-04-01', '06:00', '21:00', 400), day('2026-04-02', '05:00', '17:00')]); // 8 時間
    expect(rules(b, 'violation')).toContain('休息期間の下限');
    const c = checkDriverHours([day('2026-04-01', '06:00', '18:00'), day('2026-04-02', '05:00', '17:00')]); // 11 時間
    expect(rules(c)).toEqual([]);
  });
  it('夜をまたぐ勤務の休息期間（22:00〜06:00 の翌日、次の始業が 17:00 なら 11 時間）', () => {
    const r = checkDriverHours([day('2026-04-01', '22:00', '06:00', 360), day('2026-04-02', '17:00', '23:00', 300)]);
    expect(r.daily[1]!.restBeforeMin).toBe(660);
    expect(rules(r)).toEqual([]);
  });
  it('1 か月の拘束時間: 284 時間超は違反（ちょうどは問題なし）', () => {
    const days = Array.from({ length: 22 }, (_, i) => day(`2026-04-${String(i + 1).padStart(2, '0')}`, '06:00', '18:55', 400)); // 12 時間 55 分 × 22 日 = 284 時間 10 分
    const r = checkDriverHours(days);
    expect(r.monthlyBindMin).toBe(22 * 775);
    expect(rules(r, 'violation')).toContain('1か月の拘束時間');
    expect(rules(checkDriverHours(days.slice(0, 21)), 'violation')).not.toContain('1か月の拘束時間');
  });
  it('運転時間の 2 日平均: 9 時間を超えたら違反', () => {
    const ok = checkDriverHours([day('2026-04-01', '06:00', '19:00', 600), day('2026-04-02', '06:00', '19:00', 480)]); // 平均 9 時間
    expect(rules(ok)).not.toContain('運転時間の2日平均');
    const ng = checkDriverHours([day('2026-04-01', '06:00', '19:00', 600), day('2026-04-02', '06:00', '19:00', 481)]);
    expect(rules(ng, 'violation')).toContain('運転時間の2日平均');
  });
  it('14 時間超が 1 週間に 3 回なら注意', () => {
    const days = ['01', '03', '05'].map((d) => day(`2026-04-${d}`, '05:00', '19:30', 400)); // 14.5 時間 × 3 回（休息は十分）
    expect(rules(checkDriverHours(days), 'warning')).toContain('14時間超の回数');
    expect(rules(checkDriverHours(days.slice(0, 2)), 'warning')).not.toContain('14時間超の回数');
  });
  it('入力の並び順に依らない。連続していない日の間は休息を計算しない。不正な値は例外', () => {
    const a = [day('2026-04-02', '05:00', '17:00'), day('2026-04-01', '06:00', '18:00')];
    expect(checkDriverHours(a).daily.map((x) => x.date)).toEqual(['2026-04-01', '2026-04-02']);
    expect(checkDriverHours([day('2026-04-01', '06:00', '18:00'), day('2026-04-05', '06:00', '18:00')]).daily[1]!.restBeforeMin).toBeNull();
    expect(() => checkDriverHours([day('2026-04-01', '6:00', '25:00')])).toThrow(RangeError);
    expect(() => checkDriverHours([day('2026-04-01', '06:00', '08:00', 200, 0)])).toThrow(RangeError);
    expect(LIMITS.monthlyBindMin).toBe(17040);
  });
  it('連続運転 4 時間: 30 分以上の休憩、または 10 分以上の休憩を分けて合計 30 分でリセット', () => {
    const d = (min: number) => ({ type: 'drive' as const, min }), b = (min: number) => ({ type: 'break' as const, min });
    expect(checkContinuousDriving([d(240)])).toEqual({ ok: true, at: null });
    expect(checkContinuousDriving([d(241)])).toEqual({ ok: false, at: 0 });
    expect(checkContinuousDriving([d(150), b(15), d(150)])).toEqual({ ok: false, at: 2 }); // 15 分だけでは足りない
    expect(checkContinuousDriving([d(150), b(30), d(150)]).ok).toBe(true);
    expect(checkContinuousDriving([d(100), b(10), d(100), b(20), d(100)]).ok).toBe(true); // 10 + 20 = 30 分
    expect(checkContinuousDriving([d(100), b(9), d(100), b(9), d(100)]).ok).toBe(false); // 10 分未満は中断と認めない
  });
});
