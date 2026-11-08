import { describe, expect, it } from 'vitest';
import { addDays, addVersion, changesBetween, daysBetween, isDate, splitByVersion, validateTimeline, valueAt, versionAt, type Timeline } from '../scripts/catalog/biz-library/effectiveDated';
import { divideRound } from '../scripts/catalog/biz-library/money';
import { summarizeInvoice } from '../scripts/catalog/biz-library/jpTax';

const tl: Timeline<number> = [{ validFrom: '2014-04-01', value: 8 }, { validFrom: '2019-10-01', value: 10 }, { validFrom: '2027-04-01', value: 12 }];

describe('effectiveDated', () => {
  it('日付の検証と加減算(存在しない日・うるう日・月またぎ)', () => {
    expect(isDate('2024-02-29')).toBe(true);
    expect(isDate('2026-02-29')).toBe(false);
    expect(isDate('2026-2-1')).toBe(false);
    expect(isDate('2026-13-01')).toBe(false);
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(() => addDays('2026-02-30', 1)).toThrow(RangeError);
  });
  it('施行日の当日から新しい版、前日までは古い版。最初の施行日より前は null / 例外', () => {
    expect(valueAt(tl, '2019-09-30')).toBe(8);
    expect(valueAt(tl, '2019-10-01')).toBe(10);
    expect(valueAt(tl, '2099-01-01')).toBe(12);
    expect(versionAt(tl, '2014-03-31')).toBeNull();
    expect(() => valueAt(tl, '2014-03-31')).toThrow(/有効な設定がありません/);
    expect(() => valueAt(tl, 'abc')).toThrow(RangeError);
  });
  it('定義の検査: 昇順でない・重複・不正な日付', () => {
    expect(validateTimeline(tl)).toEqual([]);
    expect(validateTimeline([{ validFrom: '2020-01-01', value: 1 }, { validFrom: '2019-01-01', value: 2 }])).toHaveLength(1);
    expect(validateTimeline([{ validFrom: '2020-01-01', value: 1 }, { validFrom: '2020-01-01', value: 2 }])[0]).toMatch(/重複/);
    expect(validateTimeline([{ validFrom: '2020-02-30', value: 1 }])).toHaveLength(1);
  });
  it('addVersion: 元を変えず、同じ施行日と遡及は拒否(allowRetroactive で許可)、順序は保たれる', () => {
    const next = addVersion(tl, { validFrom: '2023-10-01', value: 9 }, { today: '2026-11-08', allowRetroactive: true });
    expect(next.map((v) => v.validFrom)).toEqual(['2014-04-01', '2019-10-01', '2023-10-01', '2027-04-01']);
    expect(tl).toHaveLength(3);
    expect(() => addVersion(tl, { validFrom: '2027-04-01', value: 1 }, { today: '2026-11-08' })).toThrow(/既に/);
    expect(() => addVersion(tl, { validFrom: '2026-11-08', value: 1 }, { today: '2026-11-08' })).toThrow(/allowRetroactive/);
    expect(addVersion(tl, { validFrom: '2026-11-09', value: 1 }, { today: '2026-11-08' })).toHaveLength(4);
  });
  it('splitByVersion: 期間を版ごとに分け、日数の合計が期間の日数と一致する。複数の改正をまたぐ場合・境界日', () => {
    const seg = splitByVersion(tl, '2027-03-15', '2027-04-14');
    expect(seg.map((s) => [s.from, s.to, s.days, s.version.value])).toEqual([['2027-03-15', '2027-03-31', 17, 10], ['2027-04-01', '2027-04-14', 14, 12]]);
    expect(splitByVersion(tl, '2027-04-01', '2027-04-30')).toHaveLength(1);
    expect(splitByVersion(tl, '2027-03-31', '2027-03-31')[0]!.days).toBe(1);
    const wide = splitByVersion(tl, '2019-09-01', '2027-04-30');
    expect(wide.map((s) => s.version.value)).toEqual([8, 10, 12]);
    expect(wide.reduce((n, s) => n + s.days, 0)).toBe(daysBetween('2019-09-01', '2027-04-30') + 1);
    expect(() => splitByVersion(tl, '2014-03-30', '2014-04-02')).toThrow(/有効な設定/);
    expect(() => splitByVersion(tl, '2027-04-02', '2027-04-01')).toThrow(RangeError);
  });
  it('changesBetween: (from, to] に施行される版', () => {
    expect(changesBetween(tl, '2019-10-01', '2027-04-01').map((v) => v.value)).toEqual([12]);
    expect(changesBetween(tl, '2019-09-30', '2019-10-01').map((v) => v.value)).toEqual([10]);
  });
});

describe('改正に備えた money / jpTax', () => {
  it('halfDown(五捨六入): ちょうど 0.5 だけ 0 に近い側。社会保険料の 50 銭ルール', () => {
    expect(divideRound(5, 10, 'halfDown')).toBe(0);
    expect(divideRound(6, 10, 'halfDown')).toBe(1);
    expect(divideRound(15, 10, 'halfDown')).toBe(1);
    expect(divideRound(-15, 10, 'halfDown')).toBe(-1);
    expect(divideRound(-16, 10, 'halfDown')).toBe(-2);
    expect(divideRound(5, 10, 'round')).toBe(1);
  });
  it('halfEven(銀行丸め): ちょうど 0.5 は偶数側、それ以外は通常どおり', () => {
    expect([5, 15, 25, 35].map((n) => divideRound(n, 10, 'halfEven'))).toEqual([0, 2, 2, 4]);
    expect([-5, -15, -25].map((n) => divideRound(n, 10, 'halfEven'))).toEqual([0, -2, -2]);
    expect(divideRound(26, 10, 'halfEven')).toBe(3);
    expect(divideRound(24, 10, 'halfEven')).toBe(2);
  });
  it('jpTax: 税率が変わっても(12% など)計算でき、整数でない・範囲外の税率は拒否する', () => {
    expect(summarizeInvoice([{ amount: 1000, rate: 12 }]).tax).toBe(120);
    expect(summarizeInvoice([{ amount: 1000, rate: 5 }, { amount: 1000, rate: 12 }]).byRate.map((r) => r.rate)).toEqual([12, 5]);
    expect(() => summarizeInvoice([{ amount: 1000, rate: 8.5 }])).toThrow(RangeError);
    expect(() => summarizeInvoice([{ amount: 1000, rate: -1 }])).toThrow(RangeError);
    expect(() => summarizeInvoice([{ amount: 1000, rate: 101 }])).toThrow(RangeError);
  });
});
