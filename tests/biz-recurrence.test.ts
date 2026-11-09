import { describe, expect, it } from 'vitest';
import { expand, occursOn, type Rule } from '../scripts/catalog/biz-library/recurrence';

const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const isOff = (d: string) => d === '2026-11-23' || dow(d) === 0 || dow(d) === 6;
const W = { from: '2026-11-01', to: '2026-11-30' };

describe('weekly / daily', () => {
  it('毎週 月・水。開始日より前は出ない。曜日の省略は開始日の曜日', () => {
    expect(expand({ freq: 'weekly', byWeekday: [1, 3], start: '2026-11-04' }, W)).toEqual(['2026-11-04', '2026-11-09', '2026-11-11', '2026-11-16', '2026-11-18', '2026-11-23', '2026-11-25', '2026-11-30']);
    expect(expand({ freq: 'weekly', start: '2026-11-04' }, W)).toEqual(['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25']);
  });
  it('隔週は開始日の週を 1 週目とし、月曜はじまりで数える(日曜の開始でも前の週に数えない)', () => {
    expect(expand({ freq: 'weekly', interval: 2, byWeekday: [2, 4], start: '2026-11-03' }, W)).toEqual(['2026-11-03', '2026-11-05', '2026-11-17', '2026-11-19']);
    // 開始が日曜(11/8): その週(月曜 11/2 の週)が 1 週目で、日曜は週の最後
    expect(expand({ freq: 'weekly', interval: 2, byWeekday: [0, 1], start: '2026-11-08' }, W)).toEqual(['2026-11-08', '2026-11-16', '2026-11-22', '2026-11-30']);
  });
  it('毎日・n 日ごと。count は規則が生む回数、until は当日を含む', () => {
    expect(expand({ freq: 'daily', interval: 3, start: '2026-11-01', count: 4 }, W)).toEqual(['2026-11-01', '2026-11-04', '2026-11-07', '2026-11-10']);
    expect(expand({ freq: 'daily', start: '2026-11-28', until: '2026-12-02' }, W)).toEqual(['2026-11-28', '2026-11-29', '2026-11-30']);
    expect(expand({ freq: 'daily', start: '2026-11-28', until: '2026-12-02' }, { from: '2026-11-30', to: '2026-12-10' })).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });
  it('期間の途中からでも count は開始日から数える(from より前の回も回数に入る)', () => {
    expect(expand({ freq: 'weekly', start: '2026-11-02', count: 3 }, { from: '2026-11-10', to: '2026-12-31' })).toEqual(['2026-11-16']); // 11/2・11/9・11/16 のうち期間内は 11/16 だけ
  });
});

describe('monthly', () => {
  it('日付指定: 31 日が無い月は月末に寄せる(既定)か、その月は無し', () => {
    const r: Rule = { freq: 'monthly', byMonthDay: 31, start: '2026-10-31' };
    expect(expand(r, { from: '2026-10-01', to: '2027-03-31' })).toEqual(['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31']);
    expect(expand({ ...r, monthEnd: 'skip' }, { from: '2026-10-01', to: '2027-03-31' })).toEqual(['2026-10-31', '2026-12-31', '2027-01-31', '2027-03-31']);
    expect(expand({ ...r, byMonthDay: 29, start: '2028-01-29' }, { from: '2028-01-01', to: '2028-03-31' })).toEqual(['2028-01-29', '2028-02-29', '2028-03-29']); // 閏年
  });
  it('第 n 曜日と最終曜日。隔月', () => {
    expect(expand({ freq: 'monthly', nth: 2, byWeekday: [2], start: '2026-11-01' }, { from: '2026-11-01', to: '2027-01-31' })).toEqual(['2026-11-10', '2026-12-08', '2027-01-12']);
    expect(expand({ freq: 'monthly', nth: -1, byWeekday: [5], start: '2026-11-01' }, { from: '2026-11-01', to: '2027-01-31' })).toEqual(['2026-11-27', '2026-12-25', '2027-01-29']);
    expect(expand({ freq: 'monthly', nth: 1, byWeekday: [1], interval: 2, start: '2026-11-01' }, { from: '2026-11-01', to: '2027-05-31' })).toEqual(['2026-11-02', '2027-01-04', '2027-03-01', '2027-05-03']);
    expect(expand({ freq: 'monthly', nth: 4, byWeekday: [4], start: '2026-11-01' }, { from: '2026-11-01', to: '2026-11-30' })).toEqual(['2026-11-26']);
  });
  it('開始日が月の途中でも、その月の対象日が開始日より前なら出ない', () => {
    expect(expand({ freq: 'monthly', byMonthDay: 5, start: '2026-11-10' }, { from: '2026-11-01', to: '2027-01-31' })).toEqual(['2026-12-05', '2027-01-05']);
  });
});

describe('除外日・休業日', () => {
  const r: Rule = { freq: 'weekly', byWeekday: [1], start: '2026-11-02' };
  it('除外日は出ない(count には数える)', () => {
    expect(expand({ ...r, exdates: ['2026-11-09'] }, W)).toEqual(['2026-11-02', '2026-11-16', '2026-11-23', '2026-11-30']);
    expect(expand({ ...r, count: 3, exdates: ['2026-11-09'] }, W)).toEqual(['2026-11-02', '2026-11-16']);
  });
  it('休業日(11/23 祝): keep はそのまま、skip は無し、next / previous は前後の営業日', () => {
    expect(expand(r, { ...W, isOff })).toContain('2026-11-23');
    expect(expand(r, { ...W, isOff, onOff: 'skip' })).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-30']);
    expect(expand(r, { ...W, isOff, onOff: 'next' })).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-24', '2026-11-30']);
    expect(expand(r, { ...W, isOff, onOff: 'previous' })).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-20', '2026-11-30']);
  });
  it('ずらした先が期間内に入る・同じ日に重なったら 1 件・ずらす前の日の除外でも除かれる', () => {
    // 11/22(日)に当たる毎週日曜 → 休業日なので next で 11/24。期間が 11/24 だけでも出る
    expect(expand({ freq: 'weekly', byWeekday: [0], start: '2026-11-01' }, { from: '2026-11-24', to: '2026-11-24', isOff, onOff: 'next' })).toEqual(['2026-11-24']);
    const dup = expand({ freq: 'weekly', byWeekday: [6, 0], start: '2026-11-07' }, { ...W, isOff, onOff: 'next' }); // 土・日とも翌月曜に寄る
    expect(new Set(dup).size).toBe(dup.length);
    expect(expand({ ...r, exdates: ['2026-11-23'] }, { ...W, isOff, onOff: 'next' })).not.toContain('2026-11-24');
    expect(() => expand(r, { ...W, isOff: () => true, onOff: 'next' })).toThrow(/営業日/);
  });
  it('occursOn', () => {
    expect(occursOn(r, '2026-11-09')).toBe(true);
    expect(occursOn(r, '2026-11-10')).toBe(false);
    expect(occursOn(r, '2026-11-23', { isOff, onOff: 'skip' })).toBe(false);
  });
});

describe('入力の検証', () => {
  it('不正な規則・期間は例外', () => {
    const w = { freq: 'weekly' as const, start: '2026-11-02' };
    expect(() => expand({ ...w, interval: 0 }, W)).toThrow();
    expect(() => expand({ ...w, until: '2026-12-01', count: 3 }, W)).toThrow(/同時/);
    expect(() => expand({ ...w, count: 1001 }, W)).toThrow();
    expect(() => expand({ ...w, byWeekday: [7] }, W)).toThrow();
    expect(() => expand({ freq: 'monthly', start: '2026-11-02' }, W)).toThrow(/byMonthDay/);
    expect(() => expand({ freq: 'monthly', start: '2026-11-02', byMonthDay: 5, nth: 2, byWeekday: [1] }, W)).toThrow();
    expect(() => expand({ freq: 'monthly', start: '2026-11-02', nth: 5, byWeekday: [1] }, W)).toThrow();
    expect(() => expand({ freq: 'monthly', start: '2026-11-02', nth: 2, byWeekday: [1, 2] }, W)).toThrow();
    expect(() => expand({ freq: 'monthly', start: '2026-11-02', byMonthDay: 32 }, W)).toThrow();
    expect(() => expand({ ...w, byMonthDay: 5 }, W)).toThrow(/monthly のみ/);
    expect(() => expand({ freq: 'daily', start: '2026-11-02', byWeekday: [1] }, W)).toThrow();
    expect(() => expand(w, { from: '2026-11-30', to: '2026-11-01' })).toThrow();
    expect(() => expand(w, { from: '2026-11-01', to: '2037-01-01' })).toThrow(/超える/);
    expect(() => expand({ ...w, start: '2026-02-30' }, W)).toThrow(/invalid date/);
    expect(() => expand({ ...w, exdates: ['bad'] }, W)).toThrow(/invalid date/);
  });
});
