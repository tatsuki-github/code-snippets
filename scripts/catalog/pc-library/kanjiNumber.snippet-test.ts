import { describe, expect, it } from 'vitest';
import { parseJapaneseBigInt, parseJapaneseNumber, toJapaneseUnits, toKanji } from './kanjiNumber';

describe('parseJapaneseNumber', () => {
  it('漢数字・大字・算用数字の混在・位取り表記・単位・負数', () => {
    const cases: [string, number][] = [
      ['零', 0], ['十', 10], ['十一', 11], ['二十', 20], ['百五', 105], ['千二百三十四', 1234], ['一千', 1000],
      ['一万二千', 12000], ['十万', 100000], ['百二十三万四千五百六十七', 1234567], ['一億二千万', 120000000],
      ['１２億３４５６万', 1234560000], ['1,234万5千円', 12345000], ['2千5百', 2500], ['3.5万', 35000], ['1.25億', 125000000],
      ['二〇二六', 2026], ['一二三四', 1234], ['二〇二六年', 2026], ['金壱萬弐阡円也', 12000], ['参拾', 30],
      ['マイナス五百', -500], ['△1,000', -1000], ['¥12,000', 12000], ['5人', 5], ['１０個', 10], ['三兆', 3e12],
    ];
    for (const [s, n] of cases) expect(parseJapaneseNumber(s), s).toBe(n);
  });
  it('読めない・あいまいな表記は null（推測しない）', () => {
    for (const s of ['', '約3万', '万', '一万二万', '三十五六', '12三', 'abc', '3万x', '1.2.3']) expect(parseJapaneseNumber(s), s).toBeNull();
  });
  it('大きな数は BigInt で正確に読む', () => {
    expect(parseJapaneseBigInt('九千九百九十九京九千九百九十九兆')).toBe(99999999n * 10n ** 12n); // 9999 京 + 9999 兆
    expect(parseJapaneseBigInt('-1')).toBe(-1n);
    expect(parseJapaneseBigInt('1.5')).toBeNull();
  });
});

describe('toKanji / toJapaneseUnits', () => {
  it('漢数字にして、読み直すと元に戻る（0〜10 万とランダムな大きな数）', () => {
    for (let n = 0; n <= 100_000; n += n < 2000 ? 1 : 97) expect(parseJapaneseNumber(toKanji(n)), String(n)).toBe(n);
    let seed = 5;
    for (let i = 0; i < 500; i++) {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      const n = seed * 4096 + (seed % 4096);
      expect(parseJapaneseNumber(toKanji(n))).toBe(n);
      expect(parseJapaneseNumber(toKanji(n, { daiji: true }))).toBe(n);
    }
  });
  it('表記の細部', () => {
    expect(toKanji(0)).toBe('〇');
    expect(toKanji(10)).toBe('十');
    expect(toKanji(1111)).toBe('千百十一');
    expect(toKanji(10000)).toBe('一万');
    expect(toKanji(100_010_000)).toBe('一億一万');
    expect(toKanji(-42)).toBe('マイナス四十二');
    expect(toKanji(2026, { style: 'positional' })).toBe('二〇二六');
    expect(toKanji(123000, { daiji: true })).toBe('壱拾弐萬参千');
    expect(() => toKanji(1.5)).toThrow(RangeError);
    expect(toJapaneseUnits(1_234_567_890)).toBe('12億3456万7890');
    expect(toJapaneseUnits(100_000_000)).toBe('1億');
    expect(toJapaneseUnits(-30500)).toBe('-3万500');
    expect(toJapaneseUnits(12345.678, { fractionDigits: 2 })).toBe('1万2345.68');
    expect(toJapaneseUnits(0.5, { fractionDigits: 1 })).toBe('0.5');
  });
});
