import { describe, expect, it } from 'vitest';
import { inspectLas12Header } from './las12Header';

function las(over: { format?: number; recordSize?: number; points?: number; scale?: number; min?: number[]; max?: number[]; minor?: number; sig?: string; headerSize?: number } = {}) {
  const b = new Uint8Array(227);
  const v = new DataView(b.buffer);
  b.set(new TextEncoder().encode(over.sig ?? 'LASF'));
  v.setUint8(24, 1); v.setUint8(25, over.minor ?? 2);
  v.setUint16(94, over.headerSize ?? 227, true); v.setUint32(96, 227, true);
  v.setUint8(104, over.format ?? 0); v.setUint16(105, over.recordSize ?? 20, true); v.setUint32(107, over.points ?? 10, true);
  [131, 139, 147].forEach((o) => v.setFloat64(o, over.scale ?? 0.01, true));
  const min = over.min ?? [0, 0, 0], max = over.max ?? [100, 200, 300];
  [187, 203, 219].forEach((o, i) => v.setFloat64(o, min[i]!, true));
  [179, 195, 211].forEach((o, i) => v.setFloat64(o, max[i]!, true));
  return b;
}

describe('las12Header', () => {
  it('LAS 1.2 のヘッダーから、点数・データの範囲・形式・スケールと座標の範囲を読む', () => {
    expect(inspectLas12Header(las(), 427)).toEqual({ points: 10, dataOffset: 227, dataEnd: 427, format: 0, scale: [0.01, 0.01, 0.01], min: [0, 0, 0], max: [100, 200, 300] });
  });
  it('ファイルが点データの終わりより短ければ（途中で切れた転送）拒否する。ちょうどは可', () => {
    expect(() => inspectLas12Header(las(), 426)).toThrow('LAS point data is truncated');
    expect(inspectLas12Header(las(), 10_000).dataEnd).toBe(427);
  });
  it('点形式ごとの最小のレコード長（形式 0 は 20、形式 1 は 28 …）を下回れば拒否する', () => {
    expect(() => inspectLas12Header(las({ recordSize: 19 }), 10_000)).toThrow('Invalid LAS point layout');
    expect(() => inspectLas12Header(las({ format: 1, recordSize: 27 }), 10_000)).toThrow('Invalid LAS point layout');
    expect(inspectLas12Header(las({ format: 1, recordSize: 28 }), 10_000).format).toBe(1);
    expect(() => inspectLas12Header(las({ format: 4 }), 10_000)).toThrow('Invalid LAS point layout');
  });
  it('LAS 1.2 でない（署名・版）・ヘッダーサイズが短い場合は拒否する', () => {
    expect(() => inspectLas12Header(las({ sig: 'XXXX' }), 10_000)).toThrow('Expected LAS 1.2');
    expect(() => inspectLas12Header(las({ minor: 4 }), 10_000)).toThrow('Expected LAS 1.2');
    expect(() => inspectLas12Header(las({ headerSize: 100 }), 10_000)).toThrow('Invalid LAS point layout');
  });
  it('スケールが 0 以下・最小が最大より大きい座標は拒否する。短いヘッダーも拒否', () => {
    expect(() => inspectLas12Header(las({ scale: 0 }), 10_000)).toThrow('Invalid LAS coordinates');
    expect(() => inspectLas12Header(las({ min: [5, 0, 0], max: [1, 1, 1] }), 10_000)).toThrow('Invalid LAS coordinates');
    expect(() => inspectLas12Header(las().subarray(0, 100), 10_000)).toThrow(RangeError);
    expect(() => inspectLas12Header(las(), 100)).toThrow(RangeError);
  });
});
