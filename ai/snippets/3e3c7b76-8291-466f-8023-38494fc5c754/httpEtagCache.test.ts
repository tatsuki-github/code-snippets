import { describe, expect, it } from 'vitest';
import { planEtagRevalidation } from './httpEtagCache';

const etag = '"v1"';

describe('httpEtagCache', () => {
  it('If-None-Match が無ければ 200。HEAD は本文を送らない', () => {
    expect(planEtagRevalidation('GET', etag, null)).toEqual({ status: 200, sendBody: true, etag });
    expect(planEtagRevalidation('HEAD', etag, undefined)).toEqual({ status: 200, sendBody: false, etag });
  });
  it('ETag が一致すれば 304（本文なし）。弱い比較なので W/ の有無は無視する', () => {
    expect(planEtagRevalidation('GET', etag, '"v1"')).toEqual({ status: 304, sendBody: false, etag });
    expect(planEtagRevalidation('GET', etag, 'W/"v1"').status).toBe(304);
    expect(planEtagRevalidation('GET', 'W/"v1"', '"v1"').status).toBe(304);
  });
  it('複数の候補のどれかに一致すれば 304、どれも違えば 200', () => {
    expect(planEtagRevalidation('GET', etag, '"v0", "v1" , "v2"').status).toBe(304);
    expect(planEtagRevalidation('GET', etag, '"v0", "v2"').status).toBe(200);
  });
  it('* は常に 304', () => {
    expect(planEtagRevalidation('GET', etag, '*').status).toBe(304);
  });
  it('壊れたヘッダ・長すぎるヘッダは条件なしと同じく 200（安全側）', () => {
    expect(planEtagRevalidation('GET', etag, 'v1').status).toBe(200);
    expect(planEtagRevalidation('GET', etag, '"v1" "v2"').status).toBe(200);
    expect(planEtagRevalidation('GET', etag, '"v1"' + ' '.repeat(9000)).status).toBe(200);
  });
  it('現在の ETag が不正なら例外', () => {
    expect(() => planEtagRevalidation('GET', 'v1', null)).toThrow(TypeError);
    expect(() => planEtagRevalidation('GET', '"a"b"', null)).toThrow(TypeError);
  });
});
