import { describe, expect, it } from 'vitest';
import { formatServiceTime, lastDeparture, nextDepartures, parseServiceTime, type Trip } from '../scripts/catalog/biz-library/timetable';

const T = (id: string, time: string, dayTypes = ['weekday'], route = 'A'): Trip => ({ id, route, dest: 'X', minutes: parseServiceTime(time), dayTypes });
const weekday = () => 'weekday';
const fmt = (ds: ReturnType<typeof nextDepartures>) => ds.map((d) => `${d.date} ${d.time} ${d.trip.id} +${d.waitMin}`);

describe('時刻の表記', () => {
  it('25:30 などを分に、分を運行日の表記に', () => {
    expect(parseServiceTime('5:10')).toBe(310);
    expect(parseServiceTime('25:30')).toBe(1530);
    expect(parseServiceTime('47:59')).toBe(2879);
    expect(formatServiceTime(1530)).toBe('25:30');
    expect(formatServiceTime(0)).toBe('00:00');
    for (const bad of ['48:00', '12:60', '1230', 'ab', '', '-1:00']) expect(() => parseServiceTime(bad)).toThrow(RangeError);
    expect(() => formatServiceTime(2880)).toThrow(RangeError);
    expect(() => formatServiceTime(1.5)).toThrow(RangeError);
  });
});

describe('nextDepartures', () => {
  const trips = [T('t1', '23:50'), T('t2', '24:20'), T('t3', '25:05'), T('t4', '5:10'), T('t5', '12:00')];
  it('深夜 0 時を過ぎても、前日の運行日の続き(24:20・25:05)が出る。暦の日付と時刻で返す', () => {
    expect(fmt(nextDepartures(trips, { date: '2026-11-10', time: '00:10' }, { dayType: weekday, count: 3 }))).toEqual(['2026-11-10 00:20 t2 +10', '2026-11-10 01:05 t3 +55', '2026-11-10 05:10 t4 +300']);
  });
  it('夜の時点では当日の便と、翌日の始発・深夜便も窓の中なら出る', () => {
    expect(fmt(nextDepartures(trips, { date: '2026-11-09', time: '23:55' }, { dayType: weekday, count: 3 }))).toEqual(['2026-11-10 00:20 t2 +25', '2026-11-10 01:05 t3 +70', '2026-11-10 05:10 t4 +315']);
  });
  it('ちょうどの時刻の便は含む。withinMin で窓を絞る。件数の上限', () => {
    expect(fmt(nextDepartures(trips, { date: '2026-11-09', time: '12:00' }, { dayType: weekday, count: 1 }))).toEqual(['2026-11-09 12:00 t5 +0']);
    expect(nextDepartures(trips, { date: '2026-11-09', time: '12:01' }, { dayType: weekday, withinMin: 60 })).toEqual([]);
    expect(nextDepartures(trips, { date: '2026-11-09', time: '00:00' }, { dayType: weekday, count: 2 })).toHaveLength(2);
  });
  it('ダイヤの種類は運行日で決まる: 土曜の深夜 0:30 は金曜(平日)ダイヤの続き', () => {
    const dayType = (d: string) => (d === '2026-11-14' ? 'saturday' : 'weekday'); // 11/14(土)
    const ts = [T('fri-late', '24:40', ['weekday']), T('sat-first', '5:30', ['saturday']), T('sat-late', '24:40', ['saturday'])];
    // 11/14 0:30 → 運行日は 11/13(金): 平日ダイヤの 24:40 が出て、土曜ダイヤの 24:40 は(運行日 11/14 の分なので)翌日 0:40
    expect(fmt(nextDepartures(ts, { date: '2026-11-14', time: '00:30' }, { dayType, count: 3 }))).toEqual(['2026-11-14 00:40 fri-late +10', '2026-11-14 05:30 sat-first +300', '2026-11-15 00:40 sat-late +1450']);
  });
  it('路線の絞り込み。同じ時刻は id 順。ダイヤに無い便は出ない。月・年をまたぐ', () => {
    const ts = [T('b', '10:00', ['weekday'], 'B'), T('a', '10:00', ['weekday'], 'A'), T('h', '10:30', ['holiday'], 'A')];
    expect(fmt(nextDepartures(ts, { date: '2026-12-31', time: '09:00' }, { dayType: weekday, count: 2 }))).toEqual(['2026-12-31 10:00 a +60', '2026-12-31 10:00 b +60']);
    expect(fmt(nextDepartures(ts, { date: '2026-12-31', time: '09:00' }, { dayType: weekday, route: 'B', count: 1 }))).toEqual(['2026-12-31 10:00 b +60']);
    expect(fmt(nextDepartures([T('late', '25:10')], { date: '2026-12-31', time: '23:00' }, { dayType: weekday, count: 1 }))).toEqual(['2027-01-01 01:10 late +130']);
  });
  it('異常系', () => {
    expect(() => nextDepartures(trips, { date: '2026-02-30', time: '10:00' }, { dayType: weekday })).toThrow(RangeError);
    expect(() => nextDepartures(trips, { date: '2026-11-09', time: '25:00' }, { dayType: weekday })).toThrow(RangeError);
    expect(nextDepartures([], { date: '2026-11-09', time: '10:00' }, { dayType: weekday })).toEqual([]);
  });
});

describe('lastDeparture', () => {
  it('終電は運行日で最も遅い便。暦では翌日になる', () => {
    const ts = [T('t1', '23:50'), T('t2', '24:20'), T('t3', '5:10'), T('s', '24:50', ['saturday'])];
    const d = lastDeparture(ts, '2026-11-09', { dayType: weekday })!;
    expect([d.trip.id, d.date, d.time, d.serviceDate]).toEqual(['t2', '2026-11-10', '00:20', '2026-11-09']);
    expect(lastDeparture(ts, '2026-11-09', { dayType: () => 'holiday' })).toBeNull();
    expect(lastDeparture(ts, '2026-11-09', { dayType: weekday, route: 'Z' })).toBeNull();
  });
});
