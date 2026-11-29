import { describe, expect, it } from 'vitest';
import { inspectFitsPrimaryHeader } from './fitsPrimaryHeader';

const card = (key: string, value: string) => (key.padEnd(8) + '= ' + value.padStart(20)).padEnd(80);
function header(cards: string[], size = 2880) {
  const bytes = new Uint8Array(size).fill(0x20);
  bytes.set(new TextEncoder().encode(cards.map((c) => c.padEnd(80)).join('')));
  return bytes;
}
const basic = (over: Record<string, string> = {}) => [card('SIMPLE', over.simple ?? 'T'), card('BITPIX', over.bitpix ?? '16'), card('NAXIS', '2'), card('NAXIS1', '100'), card('NAXIS2', '50'), 'END'];

describe('fitsPrimaryHeader', () => {
  it('ヘッダーから、ビット深度・軸の長さ・データの開始位置（2880 の倍数）・データのバイト数を読む', () => {
    expect(inspectFitsPrimaryHeader(header(basic()))).toEqual({ bitpix: 16, axes: [100, 50], dataOffset: 2880, dataBytes: '10000' });
  });
  it('浮動小数点（負の BITPIX）は絶対値のビット数で計算する。コメント（/ 以降）は無視', () => {
    const cards = [card('SIMPLE', 'T'), card('BITPIX', '-32'), (card('NAXIS', '1').slice(0, 30) + '/ comment').padEnd(80), card('NAXIS1', '10'), 'END'];
    expect(inspectFitsPrimaryHeader(header(cards))).toMatchObject({ bitpix: -32, axes: [10], dataBytes: '40' });
  });
  it('軸が 0 本ならデータは 0 バイト。END が次のブロックにあればデータの開始位置もその先', () => {
    expect(inspectFitsPrimaryHeader(header([card('SIMPLE', 'T'), card('BITPIX', '8'), card('NAXIS', '0'), 'END']))).toMatchObject({ axes: [], dataBytes: '0' });
    const filler = Array.from({ length: 40 }, (_, i) => 'COMMENT filler ' + i);
    expect(inspectFitsPrimaryHeader(header([...basic().slice(0, 5), ...filler, 'END'], 5760)).dataOffset).toBe(5760);
  });
  it('巨大な軸でも誤差なく計算する（BigInt）', () => {
    const cards = [card('SIMPLE', 'T'), card('BITPIX', '64'), card('NAXIS', '2'), card('NAXIS1', '4000000000'), card('NAXIS2', '4000000000'), 'END'];
    expect(inspectFitsPrimaryHeader(header(cards)).dataBytes).toBe('128000000000000000000');
  });
  it('短すぎる・SIMPLE が T でない・未対応の BITPIX・END が無い・キーワードの順序違いは拒否する', () => {
    expect(() => inspectFitsPrimaryHeader(new Uint8Array(100))).toThrow(RangeError);
    expect(() => inspectFitsPrimaryHeader(header(basic({ simple: 'F' })))).toThrow('SIMPLE must be true');
    expect(() => inspectFitsPrimaryHeader(header(basic({ bitpix: '7' })))).toThrow('Invalid FITS dimensions');
    expect(() => inspectFitsPrimaryHeader(header(basic().slice(0, 5)))).toThrow('Missing FITS END');
    expect(() => inspectFitsPrimaryHeader(header([card('BITPIX', '16'), card('SIMPLE', 'T')]))).toThrow('Missing FITS keyword');
  });
  it('負の軸の長さ・整数でない値は拒否する', () => {
    const neg = [card('SIMPLE', 'T'), card('BITPIX', '8'), card('NAXIS', '1'), card('NAXIS1', '-5'), 'END'];
    expect(() => inspectFitsPrimaryHeader(header(neg))).toThrow('Invalid FITS axis length');
    const bad = [card('SIMPLE', 'T'), card('BITPIX', '8'), card('NAXIS', '1'), card('NAXIS1', '1.5'), 'END'];
    expect(() => inspectFitsPrimaryHeader(header(bad))).toThrow('Invalid FITS integer');
  });
});
