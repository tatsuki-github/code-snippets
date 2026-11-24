import { describe, expect, it } from 'vitest';
import { DateParseError, excelSerialToDate, normalizeDate, normalizeDates } from './dateNormalize';

const d = (s: string, o = {}) => normalizeDate(s, { referenceDate: new Date(2026, 10, 24), ...o }).date;

describe('normalizeDate', () => {
  it('西暦のさまざまな表記と全角', () => {
    for (const s of ['2026-11-24', '2026/11/24', '2026.11.24', '20261124', '2026年11月24日', '２０２６年１１月２４日', '2026 / 11 / 24', '二〇二六年十一月二十四日']) expect(d(s), s).toBe('2026-11-24');
  });
  it('和暦（略号・元年・漢数字）と、元号の切り替わり', () => {
    expect(d('令和8年11月24日')).toBe('2026-11-24');
    expect(d('R8.11.24')).toBe('2026-11-24');
    expect(d('r08/11/24')).toBe('2026-11-24');
    expect(d('令和元年5月1日')).toBe('2019-05-01');
    expect(d('平成三十一年四月三十日')).toBe('2019-04-30');
    expect(d('H1.1.8')).toBe('1989-01-08');
    expect(d('S64.1.7')).toBe('1989-01-07');
    expect(d('昭和元年12月25日')).toBe('1926-12-25');
    expect(d('大正元年7月30日')).toBe('1912-07-30');
    expect(() => d('令和1年4月30日')).toThrow(/令和の期間外/);
    expect(() => d('平成31年5月1日')).toThrow(/平成の期間外/);
    expect(() => d('S64.1.8')).toThrow(/昭和の期間外/);
  });
  it('年なし・2 桁の年・月日年の順は警告つき', () => {
    expect(normalizeDate('12/31', { referenceDate: new Date(2026, 10, 24) })).toMatchObject({ date: '2026-12-31', warnings: ['年が無いので 2026 年として読みました'] });
    expect(d('12/31', { preferPast: true })).toBe('2025-12-31');
    expect(d('11月24日', { preferPast: true })).toBe('2026-11-24');
    expect(d('26/11/24')).toBe('2026-11-24');
    expect(d('89/1/8')).toBe('1989-01-08');
    expect(d('49/1/1', { pivotYear: 40 })).toBe('1949-01-01');
    const r = normalizeDate('03/04/2026');
    expect(r.date).toBe('2026-03-04');
    expect(r.warnings[0]).toMatch(/あいまい/);
    expect(d('03/04/2026', { order: 'DMY' })).toBe('2026-04-03');
    expect(normalizeDate('12/25/2026').warnings).toEqual([]); // 25 は月ではないのであいまいでない
  });
  it('曜日の付記を読み飛ばし、合わなければ警告', () => {
    expect(normalizeDate('2026/11/24(火)').warnings).toEqual([]);
    expect(normalizeDate('2026/11/24（水曜日）').warnings).toEqual(['曜日が合いません（水 と書かれていますが 火曜日です）']);
  });
  it('Excel のシリアル値（1900 年うるう年の誤りを考慮）', () => {
    expect(excelSerialToDate(1)).toBe('1900-01-01');
    expect(excelSerialToDate(59)).toBe('1900-02-28');
    expect(excelSerialToDate(61)).toBe('1900-03-01');
    expect(excelSerialToDate(46350)).toBe('2026-11-24');
    expect(d('45383')).toBe('2024-04-01');
    expect(() => excelSerialToDate(60)).toThrow(/1900-02-29/);
    expect(() => d('60')).toThrow(DateParseError);
  });
  it('存在しない日付・読めない文字列はエラー', () => {
    for (const s of ['2026-02-29', '2026-13-01', '2024-04-31', 'abc', '', '2026/11', '0']) expect(() => d(s), s).toThrow(DateParseError);
    expect(d('2024-02-29')).toBe('2024-02-29');
  });
  it('まとめて変換し、エラーは null と理由', () => {
    expect(normalizeDates(['2026/1/2', 'x'])).toEqual([
      { value: '2026/1/2', date: '2026-01-02', warnings: [] },
      { value: 'x', date: null, error: '日付として読めません: "x"', warnings: [] },
    ]);
  });
});
