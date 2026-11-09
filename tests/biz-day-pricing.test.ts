import { describe, expect, it } from 'vitest';
import { ageOn, categoryOf, passUsable, rankOf, ticketPrice, type Calendar, type PriceTable } from '../scripts/catalog/biz-library/dayPricing';

const cal: Calendar = {
  weekdayRank: 'low', weekendRank: 'normal', holidayRank: 'high',
  seasons: [{ from: '2026-12-26', to: '2027-01-03', rank: 'peak' }, { from: '2026-12-20', to: '2027-01-05', rank: 'high' }],
  isHoliday: (d) => d === '2026-11-23' || d === '2027-01-01', overrides: { '2026-12-24': 'high', '2026-11-10': 'closed' },
};
const table: PriceTable = {
  low: { adult: 7400, child: 4400, senior: 6800, infant: 0 }, normal: { adult: 7900, child: 4700, senior: 7300, infant: 0 },
  high: { adult: 8400, child: 5000, senior: 7800, infant: 0 }, peak: { adult: 8900, child: 5300, senior: 8300, infant: 0 },
};
const adv = [{ daysBefore: 7, pct: 5 }, { daysBefore: 30, pct: 10 }]; // 順不同でもよい

describe('rankOf', () => {
  it('優先順位: 個別の指定日 > 期間 > 祝日 > 土日 > 平日。期間は先に書いたものが優先', () => {
    expect(rankOf('2026-11-09', cal)).toBe('low'); // 月
    expect(rankOf('2026-11-14', cal)).toBe('normal'); // 土
    expect(rankOf('2026-11-23', cal)).toBe('high'); // 祝日(月)
    expect(rankOf('2026-11-10', cal)).toBe('closed'); // 指定日
    expect(rankOf('2026-12-24', cal)).toBe('high'); // 指定日(木)
    expect(rankOf('2026-12-28', cal)).toBe('peak'); // 期間 2 つに入る: 先のもの
    expect(rankOf('2026-12-21', cal)).toBe('high'); // 後ろの期間
    expect(rankOf('2027-01-01', cal)).toBe('peak'); // 祝日より期間が優先
    expect(rankOf('2027-01-04', cal)).toBe('high');
  });
  it('祝日のランク省略は土日と同じ。期間の逆順・不正な日付は例外', () => {
    expect(rankOf('2026-11-23', { weekdayRank: 'a', weekendRank: 'b', isHoliday: () => true })).toBe('b');
    expect(() => rankOf('2026-11-09', { ...cal, seasons: [{ from: '2026-12-02', to: '2026-12-01', rank: 'x' }] })).toThrow(/reversed/);
    expect(() => rankOf('2026-02-30', cal)).toThrow(/invalid date/);
  });
});

describe('ageOn / categoryOf', () => {
  it('誕生日の前日に年をとる(法律どおり): 11/10 生まれは 11/9 に 1 つ上の年齢', () => {
    expect(ageOn('2014-11-10', '2026-11-08')).toBe(11);
    expect(ageOn('2014-11-10', '2026-11-09')).toBe(12); // 前日
    expect(ageOn('2014-11-10', '2026-11-10')).toBe(12);
    expect(ageOn('2026-11-09', '2026-11-09')).toBe(0);
    expect(ageOn('2026-11-09', '2027-11-07')).toBe(0);
    expect(ageOn('2026-11-09', '2027-11-08')).toBe(1);
  });
  it('1/1 生まれは前年 12/31 に年をとる。2/29 生まれは平年は 3/1 を誕生日とする', () => {
    expect(ageOn('2014-01-01', '2025-12-31')).toBe(12);
    expect(ageOn('2014-01-01', '2025-12-30')).toBe(11);
    expect(ageOn('2016-02-29', '2027-02-27')).toBe(10);
    expect(ageOn('2016-02-29', '2027-02-28')).toBe(11); // 平年の 3/1 の前日
    expect(ageOn('2016-02-29', '2028-02-28')).toBe(12); // 閏年は 2/29 の前日の 2/28 に年をとる
    expect(ageOn('2016-02-29', '2028-02-27')).toBe(11);
  });
  it('区分: 幼児 0〜2・小人 3〜11・大人 12〜64・シニア 65〜。区分の境', () => {
    const c = (b: string, d = '2026-11-09') => categoryOf(b, d);
    // 2023-11-11 生まれは 11/10 に 3 歳になるので、11/9 はまだ 2 歳(幼児)。2023-11-09 生まれは 11/8 に 3 歳(小人)
    expect([c('2024-11-11'), c('2023-11-11'), c('2023-11-09'), c('2014-11-11'), c('2014-11-10'), c('1961-11-11'), c('1961-11-10')]).toEqual(['infant', 'infant', 'child', 'child', 'adult', 'adult', 'senior']);
    expect(() => categoryOf('2026-11-10', '2026-11-09')).toThrow(/before birth/);
    expect(() => categoryOf('1800-01-01', '2026-11-09')).toThrow(/no category/);
  });
});

describe('ticketPrice', () => {
  it('ランク × 区分の料金。前売割引は購入日から来園日までの日数で、最も大きい該当の段', () => {
    expect(ticketPrice('2026-11-09', 'adult', cal, table)).toEqual({ rank: 'low', category: 'adult', base: 7400, discountPct: 0, price: 7400 });
    const p = (purchasedOn: string) => ticketPrice('2026-12-31', 'adult', cal, table, { purchasedOn, advance: adv });
    expect(p('2026-12-01')).toMatchObject({ rank: 'peak', base: 8900, discountPct: 10, price: 8010 }); // 30 日前
    expect(p('2026-12-02')).toMatchObject({ discountPct: 5, price: 8450 }); // 29 日前 → 5%: 8,455 → 10 円未満切り捨て
    expect(p('2026-12-24')).toMatchObject({ discountPct: 5 }); // 7 日前
    expect(p('2026-12-25')).toMatchObject({ discountPct: 0, price: 8900 }); // 6 日前
    expect(p('2026-12-31')).toMatchObject({ discountPct: 0 }); // 当日
  });
  it('幼児は 0 円。unit を 1 にすると 1 円まで。料金表にないランク・区分、購入日が来園日より後は例外', () => {
    expect(ticketPrice('2026-11-09', 'infant', cal, table, { purchasedOn: '2026-09-01', advance: adv }).price).toBe(0);
    expect(ticketPrice('2026-12-31', 'adult', cal, table, { purchasedOn: '2026-12-02', advance: adv, unit: 1 }).price).toBe(8455);
    expect(() => ticketPrice('2026-11-10', 'adult', cal, table)).toThrow(/料金表にありません/);
    expect(() => ticketPrice('2026-11-09', 'student', cal, table)).toThrow(/料金表にありません/);
    expect(() => ticketPrice('2026-11-09', 'adult', cal, table, { purchasedOn: '2026-11-10' })).toThrow(/after/);
    expect(() => ticketPrice('2026-11-09', 'adult', cal, table, { purchasedOn: '2026-11-01', advance: [{ daysBefore: 1, pct: 101 }] })).toThrow();
    expect(() => ticketPrice('2026-11-09', 'adult', cal, table, { unit: 0 })).toThrow();
  });
});

describe('passUsable', () => {
  it('指定したランクの日は年間パスが使えない', () => {
    expect(passUsable('2026-12-31', cal, ['peak', 'high'])).toEqual({ usable: false, rank: 'peak' });
    expect(passUsable('2026-11-14', cal, ['peak', 'high'])).toEqual({ usable: true, rank: 'normal' });
    expect(passUsable('2026-11-14', cal, [])).toEqual({ usable: true, rank: 'normal' });
  });
});
