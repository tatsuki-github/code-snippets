import { describe, expect, it } from 'vitest';
import { capacityBytes, encodeQr, QrError, qrToSvg, qrToText, type QrCode } from './qrCode';

/** 形式情報（15 ビット）を左上から読み、BCH の検査と誤り訂正・マスクの取り出しを行う。 */
function readFormat(qr: QrCode) {
  const m = qr.modules;
  const cells: [number, number][] = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  let bits = 0;
  cells.forEach(([x, y], i) => { if (m[y]![x]) bits |= 1 << i; });
  bits ^= 0x5412;
  let rem = bits;
  for (let i = 14; i >= 10; i--) if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  return { valid: rem === 0, ecc: ['M', 'L', 'H', 'Q'][bits >>> 13]!, mask: (bits >>> 10) & 7 };
}

/** 型番 1 の符号語を、実装とは別の手順（機能パターンの位置を直接書く）で読み戻す。 */
function readVersion1(qr: QrCode): number[] {
  const size = 21;
  const isFunction = (x: number, y: number) => (x <= 8 && y <= 8) || (x >= size - 8 && y <= 8) || (x <= 8 && y >= size - 8) || x === 6 || y === 6;
  const masks = [(x: number, y: number) => (x + y) % 2 === 0, (_x: number, y: number) => y % 2 === 0, (x: number) => x % 3 === 0, (x: number, y: number) => (x + y) % 3 === 0, (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0, (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  const bits: number[] = [];
  let up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (const x of [right, right - 1]) {
      const y = up ? size - 1 - v : v;
      if (!isFunction(x, y)) bits.push(Number(qr.modules[y]![x]! !== masks[qr.mask]!(x, y)));
    }
    up = !up;
  }
  return Array.from({ length: 26 }, (_, k) => bits.slice(k * 8, k * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
}

/** リード・ソロモンのシンドロームがすべて 0（＝符号語として正しい）かを、対数表を使う別実装で確かめる。 */
function syndromesAreZero(codewords: number[], eccLength: number) {
  const exp: number[] = [], log: number[] = [];
  for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  const mul = (a: number, b: number) => (a && b ? exp[(log[a]! + log[b]!) % 255]! : 0);
  return Array.from({ length: eccLength }, (_, i) => codewords.reduce((acc, c) => mul(acc, exp[i]!) ^ c, 0)).every((s) => s === 0);
}

describe('qrCode', () => {
  it('型番 1: データ・埋め草・誤り訂正語が規格どおり', () => {
    const qr = encodeQr('HELLO', { ecc: 'M' });
    expect(qr).toMatchObject({ version: 1, size: 21, ecc: 'M' });
    const cw = readVersion1(qr);
    // 0100（バイトモード）+ 00000101（5 文字）+ 'HELLO' + 終端 0000、残りは 0xEC / 0x11 の繰り返し
    expect(cw.slice(0, 16)).toEqual([0x40, 0x54, 0x84, 0x54, 0xc4, 0xc4, 0xf0, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec]);
    expect(syndromesAreZero(cw, 10)).toBe(true);
    for (const [ecc, n] of [['L', 7], ['Q', 13], ['H', 17]] as const) expect(syndromesAreZero(readVersion1(encodeQr('abc', { ecc })), n)).toBe(true);
  });

  it('形式情報が正しく、指定したマスク・誤り訂正が入る。位置検出パターンと常に黒のマスがある', () => {
    for (const ecc of ['L', 'M', 'Q', 'H'] as const) for (let mask = 0; mask < 8; mask++) {
      const qr = encodeQr('https://example.com/', { ecc, mask });
      expect(readFormat(qr)).toEqual({ valid: true, ecc, mask });
      expect(qr.modules[qr.size - 8]![8]).toBe(true);
      const finder = (ox: number, oy: number) => Array.from({ length: 7 }, (_, y) => Array.from({ length: 7 }, (_, x) => (qr.modules[oy + y]![ox + x] ? '#' : '.')).join('')).join('/');
      for (const [x, y] of [[0, 0], [qr.size - 7, 0], [0, qr.size - 7]] as const) expect(finder(x, y)).toBe('#######/#.....#/#.###.#/#.###.#/#.###.#/#.....#/#######');
    }
    const auto = encodeQr('https://example.com/');
    expect(readFormat(auto)).toEqual({ valid: true, ecc: 'M', mask: auto.mask });
  });

  it('容量（規格の表と一致）と型番の自動選択', () => {
    expect([capacityBytes(1, 'L'), capacityBytes(1, 'H'), capacityBytes(9, 'M'), capacityBytes(10, 'M'), capacityBytes(23, 'L'), capacityBytes(40, 'L'), capacityBytes(40, 'H')]).toEqual([17, 7, 180, 213, 1091, 2953, 1273]);
    expect(encodeQr('a'.repeat(14)).version).toBe(1);
    expect(encodeQr('a'.repeat(15)).version).toBe(2);
    expect(encodeQr('あ'.repeat(5)).version).toBe(2); // UTF-8 で 15 バイト
    expect(encodeQr(new Uint8Array(2953), { ecc: 'L' })).toMatchObject({ version: 40, size: 177 });
    expect(encodeQr('a', { minVersion: 7 }).size).toBe(45);
    expect(encodeQr('')).toMatchObject({ version: 1 });
    for (let v = 1; v <= 40; v += 3) expect(encodeQr('x', { minVersion: v, maxVersion: v }).modules.every((row) => row.length === v * 4 + 17)).toBe(true);
  });

  it('入りきらないデータ・不正な指定は例外', () => {
    expect(() => encodeQr(new Uint8Array(2954), { ecc: 'L' })).toThrow(QrError);
    expect(() => encodeQr('a'.repeat(18), { maxVersion: 1, ecc: 'L' })).toThrow(/大きすぎます/);
    for (const o of [{ ecc: 'X' }, { minVersion: 0 }, { maxVersion: 41 }, { minVersion: 5, maxVersion: 4 }, { mask: 8 }, { mask: 1.5 }]) expect(() => encodeQr('a', o as never)).toThrow(QrError);
    expect(() => capacityBytes(41)).toThrow(QrError);
  });

  it('SVG: 黒マスの面積が一致し、余白・色・説明を指定できる。同じ入力からは同じ出力', () => {
    const qr = encodeQr('https://example.com/?q=<x>&y=1');
    const svg = qrToSvg(qr, { scale: 3, margin: 2, title: '<受付>' });
    const dark = qr.modules.flat().filter(Boolean).length;
    expect([...svg.matchAll(/h(\d+)v1/g)].reduce((a, m) => a + Number(m[1]), 0)).toBe(dark);
    expect(svg).toContain(`viewBox="0 0 ${qr.size + 4} ${qr.size + 4}"`);
    expect(svg).toContain(`width="${(qr.size + 4) * 3}"`);
    expect(svg).toContain('<title>&lt;受付&gt;</title>');
    expect(qrToSvg(qr)).toBe(qrToSvg(encodeQr('https://example.com/?q=<x>&y=1')));
    for (const o of [{ dark: 'red" onload="x' }, { light: 'url(x)' }, { scale: 0 }, { margin: -1 }]) expect(() => qrToSvg(qr, o)).toThrow(QrError);
    const text = qrToText(qr, 1).split('\n');
    expect(text).toHaveLength(qr.size + 2);
    expect(text.every((line) => line.length === (qr.size + 2) * 2)).toBe(true);
  });
});
