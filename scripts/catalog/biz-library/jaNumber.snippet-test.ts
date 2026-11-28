import { describe, expect, it } from 'vitest';
import { formatManOku, parseJaNumber, shortJa, toDaiji, toKanji } from './jaNumber';

describe('jaNumber', () => {
  it('万・億・兆の区切り', () => {
    expect(formatManOku(123456789)).toBe('1億2,345万6,789');
    expect(formatManOku(100000000)).toBe('1億');
    expect(formatManOku(10000)).toBe('1万');
    expect(formatManOku(10001)).toBe('1万1');
    expect(formatManOku(9999)).toBe('9,999');
    expect(formatManOku(0)).toBe('0');
    expect(formatManOku(1_0000_0000_0000)).toBe('1兆');
    expect(formatManOku(123456789, false)).toBe('1億2345万6789');
    expect(formatManOku(Number.MAX_SAFE_INTEGER)).toBe('9,007兆1,992億5,474万991');
  });
  it('短い表記', () => {
    expect(shortJa(123456789)).toBe('1.23億');
    expect(shortJa(1_500_000)).toBe('150万');
    expect(shortJa(9999)).toBe('9999');
    expect(shortJa(10000)).toBe('1万');
    expect(shortJa(2_500_000_000_000)).toBe('2.5兆');
  });
  it('漢数字: 一は十・百・千の前では省き、万・億の前では省かない', () => {
    expect(toKanji(0)).toBe('〇');
    expect(toKanji(10)).toBe('十');
    expect(toKanji(11)).toBe('十一');
    expect(toKanji(123)).toBe('百二十三');
    expect(toKanji(1010)).toBe('千十');
    expect(toKanji(10000)).toBe('一万');
    expect(toKanji(1_0001)).toBe('一万一');
    expect(toKanji(1_2345_6789)).toBe('一億二千三百四十五万六千七百八十九');
    expect(toKanji(1_0000_0000)).toBe('一億');
  });
  it('大字: 壱を省かない', () => {
    expect(toDaiji(1234)).toBe('壱千弐百参拾四');
    expect(toDaiji(10)).toBe('壱拾');
    expect(toDaiji(100000)).toBe('壱拾万');
    expect(toDaiji(0)).toBe('零');
  });
  it('数値へ戻す: 算用数字・漢数字・大字・全角・円記号・小数', () => {
    const cases: [string, number][] = [
      ['1億2,345万6,789', 123456789], ['1.5万', 15000], ['3億2千万', 320000000], ['百二十三', 123], ['壱千弐百参拾四', 1234],
      ['１２，３４５', 12345], ['3,000円', 3000], ['¥1,200', 1200], ['万', 10000], ['十', 10], ['二十', 20], ['千五百', 1500], ['一万二千', 12000], ['2千', 2000], ['12', 12], ['0.5', 0.5],
    ];
    for (const [s, n] of cases) expect(parseJaNumber(s), s).toBe(n);
  });
  it('解釈できないものは NaN', () => {
    for (const s of ['', '   ', 'abc', '1万abc', '円']) expect(parseJaNumber(s), s).toBeNaN();
  });
  it('往復: 表記 → 数値 → 表記', () => {
    for (const n of [0, 7, 10, 99, 100, 1010, 9999, 10000, 12345, 100000, 123456789, 1_0000_0000_0001]) {
      expect(parseJaNumber(formatManOku(n))).toBe(n);
      expect(parseJaNumber(toKanji(n))).toBe(n);
      expect(parseJaNumber(toDaiji(n))).toBe(n);
    }
  });
  it('範囲外・小数・負数は例外', () => {
    expect(() => formatManOku(-1)).toThrow(RangeError);
    expect(() => formatManOku(1.5)).toThrow(RangeError);
    expect(() => toKanji(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});
