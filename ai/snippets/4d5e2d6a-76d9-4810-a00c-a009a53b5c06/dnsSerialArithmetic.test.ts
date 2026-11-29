import { describe, expect, it } from 'vitest';
import { compareDnsSerial } from './dnsSerialArithmetic';

describe('compareDnsSerial（RFC 1982 の通し番号の比較）', () => {
  it('通常の大小・同じ値', () => {
    expect(compareDnsSerial(2026040101, 2026040100)).toBe('newer');
    expect(compareDnsSerial(2026040100, 2026040101)).toBe('older');
    expect(compareDnsSerial(5, 5)).toBe('equal');
  });
  it('2^32 を回り込んだ後も新しいと判定する（4294967295 の次は 0）', () => {
    expect(compareDnsSerial(0, 4294967295)).toBe('newer');
    expect(compareDnsSerial(4294967295, 0)).toBe('older');
    expect(compareDnsSerial(10, 4294967290)).toBe('newer');
  });
  it('ちょうど 2^31 離れた比較は未定義（RFC 1982）', () => {
    expect(compareDnsSerial(2147483648, 0)).toBe('undefined');
    expect(compareDnsSerial(0, 2147483648)).toBe('undefined');
    expect(compareDnsSerial(2147483647, 0)).toBe('newer'); // 2^31 - 1 離れていれば新しい
    expect(compareDnsSerial(2147483649, 0)).toBe('older'); // 2^31 + 1 は古い扱い
  });
  it('範囲外・整数でない値は RangeError', () => {
    for (const bad of [-1, 4294967296, 1.5, Number.NaN]) expect(() => compareDnsSerial(bad, 0), String(bad)).toThrow(RangeError);
    expect(() => compareDnsSerial(0, -1)).toThrow(RangeError);
  });
});
