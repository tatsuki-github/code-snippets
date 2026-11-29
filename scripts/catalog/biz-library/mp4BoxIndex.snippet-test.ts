import { describe, expect, it } from 'vitest';
import { indexMp4Boxes } from './mp4BoxIndex';

function box(type: string, payload = 0, size?: number) {
  const total = size ?? 8 + payload;
  const b = new Uint8Array(Math.max(total, 8));
  new DataView(b.buffer).setUint32(0, size === 0 ? 0 : total);
  b.set(new TextEncoder().encode(type), 4);
  return b;
}
const cat = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

describe('mp4BoxIndex', () => {
  it('先頭から順にボックス（種類・位置・大きさ）を並べる。moov が mdat より前なら fastStart', () => {
    const r = indexMp4Boxes(cat(box('ftyp', 8), box('moov', 4), box('mdat', 100)));
    expect(r.boxes).toEqual([{ type: 'ftyp', offset: 0, size: 16 }, { type: 'moov', offset: 16, size: 12 }, { type: 'mdat', offset: 28, size: 108 }]);
    expect(r.fastStart).toBe(true);
  });
  it('moov が mdat より後ろなら fastStart=false。どちらかが無ければ null', () => {
    expect(indexMp4Boxes(cat(box('ftyp', 8), box('mdat', 10), box('moov', 4))).fastStart).toBe(false);
    expect(indexMp4Boxes(cat(box('ftyp', 8), box('mdat', 10))).fastStart).toBeNull();
  });
  it('大きさ 0 は「ファイルの終わりまで」、大きさ 1 は 64 ビットの拡張サイズ', () => {
    const rest = cat(box('ftyp', 8), box('mdat', 0, 0), new Uint8Array(20));
    expect(indexMp4Boxes(rest).boxes[1]).toEqual({ type: 'mdat', offset: 16, size: 28 });
    const ext = new Uint8Array(24);
    const v = new DataView(ext.buffer);
    v.setUint32(0, 1); ext.set(new TextEncoder().encode('mdat'), 4); v.setBigUint64(8, 24n);
    expect(indexMp4Boxes(ext).boxes).toEqual([{ type: 'mdat', offset: 0, size: 24 }]);
  });
  it('はみ出す大きさ・ヘッダーより小さい大きさ・途中で切れたヘッダー・不正な種類名は拒否する', () => {
    const tooBig = box('ftyp', 8); new DataView(tooBig.buffer).setUint32(0, 1000);
    expect(() => indexMp4Boxes(tooBig)).toThrow('Invalid ISO BMFF box size');
    const tooSmall = box('ftyp', 8); new DataView(tooSmall.buffer).setUint32(0, 4);
    expect(() => indexMp4Boxes(tooSmall)).toThrow('Invalid ISO BMFF box size');
    expect(() => indexMp4Boxes(cat(box('ftyp', 0), new Uint8Array(3)))).toThrow('Truncated ISO BMFF box');
    const badType = box('ftyp', 0); badType[5] = 0x01;
    expect(() => indexMp4Boxes(badType)).toThrow('Invalid ISO BMFF box type');
  });
  it('空のファイル・ボックス数の上限超過は拒否する', () => {
    expect(() => indexMp4Boxes(new Uint8Array(0))).toThrow('Empty');
    expect(() => indexMp4Boxes(cat(box('free'), box('free'), box('free')), 2)).toThrow('limit exceeded');
    expect(() => indexMp4Boxes(box('free'), 0)).toThrow(RangeError);
  });
});
