import { describe, expect, it } from 'vitest';
import { forecastCash } from './cashflowForecast';

const base = {
  openingBalance: 1_000_000, from: '2026-04-01', to: '2026-04-30',
  events: [
    { date: '2026-04-10', amount: -400_000 },
    { date: '2026-04-25', amount: -1_800_000 },
    { date: '2026-04-30', amount: 2_000_000 },
  ],
};

describe('cashflowForecast', () => {
  it('日ごとの残高。期末は 1,000,000 - 400,000 - 1,800,000 + 2,000,000 = 800,000', () => {
    const f = forecastCash(base);
    expect(f.days).toHaveLength(30);
    expect(f.days[9]).toEqual({ date: '2026-04-10', change: -400_000, balance: 600_000 });
    expect(f.endingBalance).toBe(800_000);
  });
  it('資金ショート: 25 日に -1,200,000。最低残高の日と不足額', () => {
    const f = forecastCash(base);
    expect(f.shortfallDate).toBe('2026-04-25');
    expect(f.lowest).toEqual({ date: '2026-04-25', balance: -1_200_000 });
    expect(f.maxShortfall).toBe(1_200_000);
  });
  it('下限残高を決められる。ショートが無ければ null / 0', () => {
    const f = forecastCash({ ...base, events: [{ date: '2026-04-10', amount: -400_000 }], minBalance: 500_000 });
    expect(f.shortfallDate).toBeNull();
    expect(f.maxShortfall).toBe(0);
    const g = forecastCash({ ...base, events: [{ date: '2026-04-10', amount: -400_000 }], minBalance: 700_000 });
    expect(g.shortfallDate).toBe('2026-04-10');
    expect(g.maxShortfall).toBe(100_000);
  });
  it('同じ日の複数の予定は合算。期間前の予定は無視し、期間後は残高に影響しない', () => {
    const f = forecastCash({ openingBalance: 0, from: '2026-04-01', to: '2026-04-03', events: [
      { date: '2026-04-02', amount: 100 }, { date: '2026-04-02', amount: -30 },
      { date: '2026-03-31', amount: 999 }, { date: '2026-04-04', amount: 999 },
    ] });
    expect(f.days.map((d) => d.balance)).toEqual([0, 70, 70]);
  });
  it('うるう年の 2 月 29 日を通る。1 日だけの期間', () => {
    expect(forecastCash({ openingBalance: 0, from: '2028-02-28', to: '2028-03-01', events: [] }).days.map((d) => d.date)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
    expect(forecastCash({ openingBalance: 5, from: '2026-04-01', to: '2026-04-01', events: [] }).days).toHaveLength(1);
  });
  it('不正な期間・日付・金額は例外', () => {
    expect(() => forecastCash({ ...base, from: '2026-04-30', to: '2026-04-01' })).toThrow(RangeError);
    expect(() => forecastCash({ ...base, from: '2026-02-30' })).toThrow(RangeError);
    expect(() => forecastCash({ ...base, events: [{ date: '2026-04-10', amount: Number.NaN }] })).toThrow(RangeError);
    expect(() => forecastCash({ ...base, events: [{ date: '2026/04/10', amount: 1 }] })).toThrow(RangeError);
  });
});
