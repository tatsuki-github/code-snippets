import { describe, expect, it } from 'vitest';
import { decodeCanIntelSignal } from './canIntelSignal';

const FRAME = '0102030405060708';

describe('canIntelSignal', () => {
  it('Intel（リトルエンディアン）で、開始ビットと長さの範囲を取り出す', () => {
    expect(decodeCanIntelSignal(FRAME, { startBit: 0, length: 8 })).toEqual({ raw: '1', physical: 1 });
    expect(decodeCanIntelSignal(FRAME, { startBit: 8, length: 16 })).toEqual({ raw: String(0x0302), physical: 0x0302 });
    expect(decodeCanIntelSignal(FRAME, { startBit: 4, length: 8 }).raw).toBe(String(0x20)); // バイトをまたぐ
  });
  it('係数とオフセットで物理値にする（物理値 = 生の値 × 係数 + オフセット）', () => {
    expect(decodeCanIntelSignal('0a00', { startBit: 0, length: 16, factor: 0.5, offset: -2 })).toEqual({ raw: '10', physical: 3 });
  });
  it('符号つきは、最上位ビットが立っていれば負数（2 の補数）', () => {
    expect(decodeCanIntelSignal('ff', { startBit: 0, length: 8 }).physical).toBe(255);
    expect(decodeCanIntelSignal('ff', { startBit: 0, length: 8, signed: true })).toEqual({ raw: '-1', physical: -1 });
    expect(decodeCanIntelSignal('0f', { startBit: 0, length: 4, signed: true }).raw).toBe('-1');
    expect(decodeCanIntelSignal('07', { startBit: 0, length: 4, signed: true }).raw).toBe('7');
  });
  it('64 ビットでも誤差なく生の値を文字列で返す。安全な整数に収まらなければ物理値は null', () => {
    expect(decodeCanIntelSignal('ffffffffffffffff', { startBit: 0, length: 64 })).toEqual({ raw: '18446744073709551615', physical: null });
    expect(decodeCanIntelSignal('ffffffffffffffff', { startBit: 0, length: 64, signed: true })).toEqual({ raw: '-1', physical: -1 });
  });
  it('フレームの外・長さ 0 や 65 以上・不正な係数は拒否し、16 進でないフレームも拒否する', () => {
    expect(() => decodeCanIntelSignal(FRAME, { startBit: 60, length: 8 })).toThrow(RangeError);
    expect(() => decodeCanIntelSignal(FRAME, { startBit: 0, length: 0 })).toThrow(RangeError);
    expect(() => decodeCanIntelSignal(FRAME, { startBit: 0, length: 65 })).toThrow(RangeError);
    expect(() => decodeCanIntelSignal(FRAME, { startBit: -1, length: 8 })).toThrow(RangeError);
    expect(() => decodeCanIntelSignal(FRAME, { startBit: 0, length: 8, factor: NaN })).toThrow(RangeError);
    expect(() => decodeCanIntelSignal('', { startBit: 0, length: 1 })).toThrow(RangeError);
    expect(() => decodeCanIntelSignal('zz', { startBit: 0, length: 1 })).toThrow(SyntaxError);
  });
});
