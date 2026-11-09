import { describe, expect, it } from 'vitest';
import { alignedPrior, fiscalQuarter, growth, missingDays, rollup, weekStart } from '../scripts/catalog/biz-library/periodCompare';

describe('alignedPrior', () => {
  it('前年同曜日は 364 日前(曜日がそろう)。前年同日は同じ月日。閏日は 2/28', () => {
    expect(alignedPrior('2026-11-09', 'yoy-weekday')).toBe('2025-11-10'); // どちらも月曜
    expect(new Date('2026-11-09').getUTCDay()).toBe(new Date('2025-11-10').getUTCDay());
    expect(alignedPrior('2026-11-09', 'yoy-date')).toBe('2025-11-09');
    expect(alignedPrior('2028-02-29', 'yoy-date')).toBe('2027-02-28');
    expect(alignedPrior('2028-03-01', 'yoy-date')).toBe('2027-03-01');
  });
  it('前月同日は無ければ月末。前週は 7 日前。年またぎ', () => {
    expect(alignedPrior('2026-03-31', 'mom')).toBe('2026-02-28');
    expect(alignedPrior('2028-03-30', 'mom')).toBe('2028-02-29');
    expect(alignedPrior('2026-01-15', 'mom')).toBe('2025-12-15');
    expect(alignedPrior('2026-01-03', 'wow')).toBe('2025-12-27');
    expect(() => alignedPrior('2026-02-30', 'mom')).toThrow(RangeError);
  });
});

describe('growth', () => {
  it('増減と増減率(小数 1 桁)。前が 0 なら率は null。負の値は絶対値で割る', () => {
    expect(growth(1200, 1000)).toEqual({ diff: 200, pct: 20 });
    expect(growth(800, 1000)).toEqual({ diff: -200, pct: -20 });
    expect(growth(1, 3)).toEqual({ diff: -2, pct: -66.7 });
    expect(growth(500, 0)).toEqual({ diff: 500, pct: null });
    expect(growth(0, 0)).toEqual({ diff: 0, pct: null });
    expect(growth(-50, -100)).toEqual({ diff: 50, pct: 50 }); // 赤字が半分になった = 改善
    expect(() => growth(NaN, 1)).toThrow(RangeError);
    expect(() => growth(1, Infinity)).toThrow(RangeError);
  });
});

describe('rollup / fiscalQuarter / weekStart', () => {
  it('週は月曜はじまり(日曜は前の月曜の週)。同じ日の値は合計、日数は日付の種類数', () => {
    expect(weekStart('2026-11-09')).toBe('2026-11-09');
    expect(weekStart('2026-11-15')).toBe('2026-11-09');
    expect(weekStart('2026-11-08')).toBe('2026-11-02');
    const r = rollup([{ date: '2026-11-02', value: 10 }, { date: '2026-11-02', value: 5 }, { date: '2026-11-04', value: 20 }, { date: '2026-11-09', value: 5 }], 'week');
    expect(r).toEqual([{ key: '2026-11-02', from: '2026-11-02', to: '2026-11-08', total: 35, days: 2, average: 17.5 }, { key: '2026-11-09', from: '2026-11-09', to: '2026-11-15', total: 5, days: 1, average: 5 }]);
  });
  it('月は暦、四半期は会計年度の開始月から 3 か月ごと(4 月始まりなら 1〜3 月は前年度の Q4)', () => {
    expect(fiscalQuarter('2026-04-01')).toEqual({ fy: 2026, quarter: 1, key: 'FY2026-Q1' });
    expect(fiscalQuarter('2026-12-31').key).toBe('FY2026-Q3');
    expect(fiscalQuarter('2027-03-31').key).toBe('FY2026-Q4');
    expect(fiscalQuarter('2026-03-31').key).toBe('FY2025-Q4');
    expect(fiscalQuarter('2026-01-15', 1).key).toBe('FY2026-Q1');
    expect(fiscalQuarter('2026-10-01', 10).key).toBe('FY2026-Q1');
    const q = rollup([{ date: '2026-12-31', value: 1 }, { date: '2027-01-01', value: 2 }, { date: '2027-03-31', value: 4 }, { date: '2027-04-01', value: 8 }], 'quarter');
    expect(q.map((b) => [b.key, b.from, b.to, b.total])).toEqual([['FY2026-Q3', '2026-10-01', '2026-12-31', 1], ['FY2026-Q4', '2027-01-01', '2027-03-31', 6], ['FY2027-Q1', '2027-04-01', '2027-06-30', 8]]);
    const m = rollup([{ date: '2028-02-29', value: 1 }, { date: '2028-02-01', value: 2 }], 'month');
    expect(m).toEqual([{ key: '2028-02', from: '2028-02-01', to: '2028-02-29', total: 3, days: 2, average: 1.5 }]);
    expect(rollup([], 'week')).toEqual([]);
  });
  it('異常系', () => {
    expect(() => fiscalQuarter('2026-04-01', 13)).toThrow(RangeError);
    expect(() => rollup([{ date: '2026-04-01', value: NaN }], 'week')).toThrow(RangeError);
    expect(() => rollup([{ date: '2026-04-31', value: 1 }], 'week')).toThrow(RangeError);
  });
});

describe('missingDays', () => {
  const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() % 6 !== 0;
  it('提出すべき営業日のうち提出が無い日。土日は求めない', () => {
    expect(missingDays(['2026-11-02', '2026-11-04'], '2026-11-02', '2026-11-09', weekday)).toEqual(['2026-11-03', '2026-11-05', '2026-11-06', '2026-11-09']);
    expect(missingDays(['2026-11-07'], '2026-11-07', '2026-11-08', weekday)).toEqual([]); // 土日だけ
    expect(missingDays([], '2026-11-02', '2026-11-02', () => true)).toEqual(['2026-11-02']);
    expect(() => missingDays([], '2026-11-03', '2026-11-02', weekday)).toThrow(RangeError);
    expect(() => missingDays(['2026-13-01'], '2026-11-02', '2026-11-03', weekday)).toThrow(RangeError);
  });
});
