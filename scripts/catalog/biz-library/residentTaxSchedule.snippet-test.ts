import { describe, expect, it } from 'vitest';
import { ResidentTaxError, remainingSchedule, residentTaxSchedule } from './residentTaxSchedule';

const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0);

describe('residentTaxSchedule', () => {
  it('年税額を 6 月〜翌年 5 月の 12 回に分ける。7 月以降は 年税額 ÷ 12 の 100 円未満切り捨て、6 月が端数をまとめて負担する', () => {
    const s = residentTaxSchedule(123_400);
    expect(s.map((m) => m.month)).toEqual([6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5]);
    expect(s[0]).toEqual({ month: 6, amount: 11_200 });
    expect(s.slice(1).every((m) => m.amount === 10_200)).toBe(true);
    expect(sum(s)).toBe(123_400);
  });
  it('割り切れる額は、すべての月が同額', () => {
    expect(residentTaxSchedule(120_000).every((m) => m.amount === 10_000)).toBe(true);
    expect(residentTaxSchedule(0).every((m) => m.amount === 0)).toBe(true);
  });
  it('どんな年税額でも合計は年税額に一致し、6 月が最大になる', () => {
    for (const tax of [1, 99, 100, 1_199, 12_345, 123_456, 987_600]) {
      const s = residentTaxSchedule(tax);
      expect(sum(s), String(tax)).toBe(tax);
      expect(s[0]!.amount).toBeGreaterThanOrEqual(Math.max(...s.slice(1).map((m) => m.amount)));
    }
  });
  it('年の途中から始める場合は、残りの月数で同じ規則（最初の月が端数を負担）', () => {
    const s = remainingSchedule(80_000, [10, 11, 12, 1, 2, 3, 4, 5]);
    expect(s.map((m) => m.amount)).toEqual([10_000, 10_000, 10_000, 10_000, 10_000, 10_000, 10_000, 10_000]);
    const odd = remainingSchedule(100_000, [10, 11, 12]);
    expect(odd.map((m) => m.amount)).toEqual([33_400, 33_300, 33_300]);
    expect(sum(odd)).toBe(100_000);
  });
  it('不正な入力（負・小数の税額、月の範囲外・重複・空）は拒否する', () => {
    expect(() => residentTaxSchedule(-1)).toThrow(ResidentTaxError);
    expect(() => residentTaxSchedule(1.5)).toThrow(ResidentTaxError);
    expect(() => remainingSchedule(100, [])).toThrow(ResidentTaxError);
    expect(() => remainingSchedule(100, [13])).toThrow(ResidentTaxError);
    expect(() => remainingSchedule(100, [6, 6])).toThrow(ResidentTaxError);
    expect(() => remainingSchedule(-1, [6])).toThrow(ResidentTaxError);
  });
});
