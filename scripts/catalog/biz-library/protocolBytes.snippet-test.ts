import { describe, expect, it } from 'vitest';
import { asciiAt, bytesFromBase64, bytesFromHex, viewOf } from './protocolBytes';

describe('protocolBytes', () => {
  it('16 進文字列をバイト列にする（大文字小文字どちらも）', () => {
    expect([...bytesFromHex('0aFF00')]).toEqual([10, 255, 0]);
    expect(bytesFromHex('')).toHaveLength(0);
  });
  it('奇数桁・16 進以外・上限超過は拒否する', () => {
    expect(() => bytesFromHex('abc')).toThrow(SyntaxError);
    expect(() => bytesFromHex('zz')).toThrow(SyntaxError);
    expect(() => bytesFromHex('0102', 1)).toThrow(SyntaxError);
    expect(bytesFromHex('0102', 2)).toHaveLength(2);
    expect(() => bytesFromHex('00', -1)).toThrow(RangeError);
  });
  it('DataView は切り出したバイト列の先頭を基準にする（byteOffset を考慮）', () => {
    const view = viewOf(Uint8Array.from([0, 0, 1, 2]).subarray(2));
    expect(view.byteLength).toBe(2);
    expect(view.getUint16(0)).toBe(0x0102);
  });
  it('Base64: パディングありなしの両方をデコードする', () => {
    expect(new TextDecoder().decode(bytesFromBase64('aGVsbG8='))).toBe('hello');
    expect(new TextDecoder().decode(bytesFromBase64('aGVsbG8'))).toBe('hello');
    expect(bytesFromBase64('')).toHaveLength(0);
  });
  it('Base64: 不正な文字・正規でない末尾ビット・上限超過は拒否する', () => {
    expect(() => bytesFromBase64('a$$$')).toThrow(SyntaxError);
    expect(() => bytesFromBase64('aGVsbG9=')).toThrow(SyntaxError); // 余分なビットが 0 でない
    expect(() => bytesFromBase64('aGVsbG8=', 3)).toThrow(SyntaxError);
    expect(bytesFromBase64('aGVsbG8=', 5)).toHaveLength(5);
    expect(() => bytesFromBase64('a')).toThrow(SyntaxError);
  });
  it('ASCII の読み出し: 範囲内の 7 ビット文字だけ。範囲外・8 ビット目つきは拒否', () => {
    const bytes = Uint8Array.from([0x68, 0x65, 0x6c, 0x6c, 0x6f, 0xe3]);
    expect(asciiAt(bytes, 0, 5)).toBe('hello');
    expect(asciiAt(bytes, 1, 0)).toBe('');
    expect(() => asciiAt(bytes, 4, 3)).toThrow(RangeError);
    expect(() => asciiAt(bytes, -1, 2)).toThrow(RangeError);
    expect(() => asciiAt(bytes, 4, 2)).toThrow(SyntaxError);
  });
});
