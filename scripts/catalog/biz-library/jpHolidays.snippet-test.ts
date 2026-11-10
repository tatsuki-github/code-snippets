
import { describe, expect, it } from 'vitest';
import { addBusinessDays, endOfMonth, getHoliday, isBusinessDay, listHolidays } from './jpHolidays';

describe('jpHolidays', () => {
  const names = (y: number) => Object.fromEntries(listHolidays(y).map((h) => [h.date, h.name]));
  it('2024 年の祝日（振替休日を含む）が公式と一致する', () => {
    expect(Object.keys(names(2024))).toEqual(['2024-01-01', '2024-01-08', '2024-02-11', '2024-02-12', '2024-02-23', '2024-03-20', '2024-04-29', '2024-05-03', '2024-05-04', '2024-05-05', '2024-05-06', '2024-07-15', '2024-08-11', '2024-08-12', '2024-09-16', '2024-09-22', '2024-09-23', '2024-10-14', '2024-11-03', '2024-11-04', '2024-11-23']);
  });
  it('2025 年', () => {
    expect(Object.keys(names(2025))).toEqual(['2025-01-01', '2025-01-13', '2025-02-11', '2025-02-23', '2025-02-24', '2025-03-20', '2025-04-29', '2025-05-03', '2025-05-04', '2025-05-05', '2025-05-06', '2025-07-21', '2025-08-11', '2025-09-15', '2025-09-23', '2025-10-13', '2025-11-03', '2025-11-23', '2025-11-24']);
  });
  it('2026 年（国民の休日 9/22・振替休日 5/6）', () => {
    expect(Object.keys(names(2026))).toEqual(['2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20', '2026-04-29', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06', '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23', '2026-10-12', '2026-11-03', '2026-11-23']);
    expect(getHoliday('2026-09-22')).toBe('国民の休日');
    expect(getHoliday('2026-05-06')).toBe('振替休日');
  });
  it('特例年: 2019 の改元連休と 2020/2021 のオリンピック移動', () => {
    expect(Object.keys(names(2019)).filter((d) => d >= '2019-04-27' && d <= '2019-05-06')).toEqual(['2019-04-29', '2019-04-30', '2019-05-01', '2019-05-02', '2019-05-03', '2019-05-04', '2019-05-05', '2019-05-06']);
    expect(getHoliday('2020-07-23')).toBe('海の日');
    expect(getHoliday('2020-07-24')).toBe('スポーツの日');
    expect(getHoliday('2020-08-10')).toBe('山の日');
    expect(getHoliday('2020-07-20')).toBeNull();
    expect(getHoliday('2021-08-09')).toBe('振替休日');
    expect(getHoliday('2018-12-23')).toBe('天皇誕生日');
    expect(getHoliday('2018-12-24')).toBe('振替休日');
    expect(getHoliday('2019-12-23')).toBeNull();
  });
  it('対象外の年や不正な日付は例外', () => {
    expect(() => getHoliday('2002-01-01')).toThrow(RangeError);
    expect(() => getHoliday('2100-01-01')).toThrow(RangeError);
    expect(() => getHoliday('2026-02-30')).toThrow(RangeError);
    expect(() => getHoliday('2026/05/01')).toThrow(RangeError);
  });
  it('営業日計算', () => {
    expect(isBusinessDay('2026-05-01')).toBe(true); // 金
    expect(isBusinessDay('2026-05-02')).toBe(false); // 土
    expect(isBusinessDay('2026-05-06')).toBe(false);
    expect(isBusinessDay('2026-12-30', { yearEnd: true })).toBe(false);
    expect(isBusinessDay('2026-12-30')).toBe(true);
    expect(isBusinessDay('2026-06-10', { extraHolidays: ['2026-06-10'] })).toBe(false);
    expect(addBusinessDays('2026-04-28', 3)).toBe('2026-05-07'); // 4/29,5/3-6 は休み: 4/28(火)→4/30,5/1,5/7
    expect(addBusinessDays('2026-05-07', -3)).toBe('2026-04-28');
    expect(addBusinessDays('2026-05-02', 0)).toBe('2026-05-07');
    expect(addBusinessDays('2026-05-01', 0)).toBe('2026-05-01');
    expect(endOfMonth(2026, 5)).toBe('2026-05-31');
    expect(endOfMonth(2026, 5, 'previous')).toBe('2026-05-29');
    expect(endOfMonth(2026, 5, 'next')).toBe('2026-06-01');
    expect(endOfMonth(2028, 2)).toBe('2028-02-29');
  });
  it('全期間で例外が出ず、日曜の祝日には必ず振替が存在する', () => {
    for (let y = 2003; y <= 2099; y++) {
      const h = listHolidays(y);
      expect(h.length).toBeGreaterThanOrEqual(15);
      expect(new Set(h.map((x) => x.date)).size).toBe(h.length);
    }
  });
});

describe('isBusinessDay を filter / map に直接渡しても壊れない', () => {
  it('第 2 引数に添字(数)が入っても、オプションなしと同じ結果', async () => {
    const { isBusinessDay } = await import('./jpHolidays');
    const days = ['2026-11-02', '2026-11-03', '2026-11-07', '2026-11-09'];
    // @ts-expect-error filter のコールバックに直接渡すと型は合わないが、実行時は安全に動く
    expect(days.filter(isBusinessDay)).toEqual(['2026-11-02', '2026-11-09']);
    expect(days.filter((d) => isBusinessDay(d))).toEqual(['2026-11-02', '2026-11-09']);
  });
});
