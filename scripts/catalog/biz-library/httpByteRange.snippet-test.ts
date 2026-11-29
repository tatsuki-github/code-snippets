import { describe, expect, it } from 'vitest';
import { planHttpByteRange } from './httpByteRange';

const plan = (over = {}) => planHttpByteRange({ length: 1000, method: 'GET', ...over });

describe('httpByteRange', () => {
  it('Range が無ければ全体を 200 で返し、Range 対応を示す', () => {
    expect(plan()).toEqual({ status: 200, start: 0, endExclusive: 1000, sendBody: true, headers: { 'accept-ranges': 'bytes', 'content-length': '1000' } });
  });
  it('先頭からの範囲・開始位置だけ・末尾 N バイト（suffix）を 206 で返す', () => {
    expect(plan({ range: 'bytes=0-499' })).toMatchObject({ status: 206, start: 0, endExclusive: 500, headers: { 'content-range': 'bytes 0-499/1000', 'content-length': '500' } });
    expect(plan({ range: 'bytes=500-' })).toMatchObject({ status: 206, start: 500, endExclusive: 1000, headers: { 'content-range': 'bytes 500-999/1000' } });
    expect(plan({ range: 'bytes=-200' })).toMatchObject({ status: 206, start: 800, endExclusive: 1000, headers: { 'content-range': 'bytes 800-999/1000' } });
  });
  it('終端が長さを超えても長さまでに切り詰め、suffix が長さ以上なら全体', () => {
    expect(plan({ range: 'bytes=900-5000' })).toMatchObject({ status: 206, start: 900, endExclusive: 1000 });
    expect(plan({ range: 'bytes=-5000' })).toMatchObject({ status: 206, start: 0, endExclusive: 1000 });
  });
  it('開始位置が長さ以上なら 416（Content-Range: bytes */長さ）', () => {
    expect(plan({ range: 'bytes=1000-' })).toEqual({ status: 416, start: 0, endExclusive: 0, sendBody: false, headers: { 'accept-ranges': 'bytes', 'content-length': '0', 'content-range': 'bytes */1000' } });
  });
  it('解釈できない・複数範囲・終端が開始より前の Range は無視して 200', () => {
    for (const range of ['bytes=0-1,5-6', 'bytes=-', 'items=0-1', 'bytes=5-2', 'garbage', 'bytes=0-' + '9'.repeat(300)]) expect(plan({ range }).status, range).toBe(200);
  });
  it('HEAD と長さ 0 は常に 200。HEAD は本文を送らない', () => {
    expect(plan({ method: 'HEAD', range: 'bytes=0-1' })).toMatchObject({ status: 200, sendBody: false });
    expect(plan({ length: 0, range: 'bytes=0-1' }).status).toBe(200);
  });
  it('巨大な値でも誤差なく扱う（BigInt）', () => {
    expect(plan({ range: 'bytes=99999999999999999999-' }).status).toBe(416);
  });
  it('If-Range: 強い ETag が一致するときだけ範囲を返し、不一致・弱い ETag・ETag なしは全体', () => {
    expect(plan({ range: 'bytes=0-9', ifRange: '"v1"', etag: '"v1"' })).toMatchObject({ status: 206, headers: { etag: '"v1"' } });
    expect(plan({ range: 'bytes=0-9', ifRange: '"v0"', etag: '"v1"' }).status).toBe(200);
    expect(plan({ range: 'bytes=0-9', ifRange: 'W/"v1"', etag: 'W/"v1"' }).status).toBe(200);
    expect(plan({ range: 'bytes=0-9', ifRange: '"v1"' }).status).toBe(200);
  });
  it('不正な長さ・ETag は拒否する', () => {
    expect(() => plan({ length: -1 })).toThrow(RangeError);
    expect(() => plan({ length: 1.5 })).toThrow(RangeError);
    expect(() => plan({ etag: 'v1' })).toThrow(TypeError);
  });
});
