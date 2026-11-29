import { describe, expect, it } from 'vitest';
import { planIntelHexSegments } from './intelHexSegments';

/** Intel HEX のレコードを作る（検査値は 2 の補数） */
const rec = (type: number, offset: number, data: number[] = []) => {
  const bytes = [data.length, offset >> 8, offset & 255, type, ...data];
  const sum = bytes.reduce((n, b) => n + b, 0);
  return ':' + [...bytes, (256 - (sum % 256)) % 256].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
};
const EOF = ':00000001FF';

describe('planIntelHexSegments', () => {
  it('データレコードを、アドレス順のセグメントにする（EOF まで）', () => {
    const r = planIntelHexSegments([rec(0, 0x0100, [1, 2, 3]), rec(0, 0x0000, [0xaa, 0xbb]), EOF].join('\n'));
    expect(r).toEqual([{ address: 0, length: 2, hex: 'aabb' }, { address: 0x100, length: 3, hex: '010203' }]);
  });
  it('拡張リニアアドレス（タイプ 04）で上位 16 ビットが入る（0x0800 → 0x08000000。STM32 のフラッシュ先頭）', () => {
    const r = planIntelHexSegments([rec(4, 0, [0x08, 0x00]), rec(0, 0x0010, [0xff]), EOF].join('\r\n'));
    expect(r).toEqual([{ address: 0x08000010, length: 1, hex: 'ff' }]);
  });
  it('空行は無視。EOF だけでも成功（セグメントなし）', () => {
    expect(planIntelHexSegments(`\n${EOF}\n`)).toEqual([]);
  });
  it('EOF がない・EOF の後ろにデータがある・: で始まらない行は SyntaxError', () => {
    expect(() => planIntelHexSegments(rec(0, 0, [1]))).toThrow(SyntaxError);
    expect(() => planIntelHexSegments([EOF, rec(0, 0, [1])].join('\n'))).toThrow(SyntaxError);
    expect(() => planIntelHexSegments(`${rec(0, 0, [1])}\nhello\n${EOF}`)).toThrow(SyntaxError);
  });
  it('検査値の誤り・長さの不一致・16 進でない文字は SyntaxError', () => {
    const good = rec(0, 0, [1, 2]);
    expect(() => planIntelHexSegments(`${good.slice(0, -2)}00\n${EOF}`)).toThrow(SyntaxError);
    expect(() => planIntelHexSegments(`${good}00\n${EOF}`)).toThrow(SyntaxError);
    expect(() => planIntelHexSegments(`:0G000001FF\n`)).toThrow(SyntaxError);
  });
  it('対応しないレコード（スタートアドレス・拡張セグメント）と、64KB を超えるレコードは SyntaxError', () => {
    expect(() => planIntelHexSegments([rec(5, 0, [0, 0, 0, 0]), EOF].join('\n'))).toThrow(SyntaxError);
    expect(() => planIntelHexSegments([rec(2, 0, [0x10, 0x00]), EOF].join('\n'))).toThrow(SyntaxError);
    expect(() => planIntelHexSegments([rec(0, 0xffff, [1, 2]), EOF].join('\n'))).toThrow(SyntaxError);
  });
  it('重なるレコードは SyntaxError、隣り合うだけなら OK', () => {
    expect(() => planIntelHexSegments([rec(0, 0, [1, 2, 3]), rec(0, 2, [9]), EOF].join('\n'))).toThrow(SyntaxError);
    expect(planIntelHexSegments([rec(0, 0, [1, 2]), rec(0, 2, [3]), EOF].join('\n'))).toHaveLength(2);
  });
  it('入力が大きすぎると RangeError', () => {
    expect(() => planIntelHexSegments('0'.repeat(4_194_305))).toThrow(RangeError);
  });
});
