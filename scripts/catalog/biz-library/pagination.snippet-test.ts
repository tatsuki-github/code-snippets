import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, pageMeta, parsePageParams, sliceWithCursor } from './pagination';

describe('pagination', () => {
  it('page/limit を解釈して offset を求める。省略時は 1 ページ目・20 件', () => {
    expect(parsePageParams({ page: '2', limit: '50' })).toEqual({ page: 2, limit: 50, offset: 50 });
    expect(parsePageParams({})).toEqual({ page: 1, limit: 20, offset: 0 });
    expect(parsePageParams({ page: 3, limit: 10 })).toEqual({ page: 3, limit: 10, offset: 20 });
    expect(parsePageParams({}, { defaultLimit: 5 }).limit).toBe(5);
  });
  it('limit は 1〜上限に収め、page は 1 以上にする', () => {
    expect(parsePageParams({ limit: '500' }).limit).toBe(100);
    expect(parsePageParams({ limit: '500' }, { maxLimit: 30 }).limit).toBe(30);
    expect(parsePageParams({ limit: '0' }).limit).toBe(1);
    expect(parsePageParams({ page: '0' }).page).toBe(1);
  });
  it('数字以外・負数・小数は拒否する（400 にする）。巨大な page も拒否', () => {
    for (const bad of ['abc', '-1', '1.5', '1e3']) expect(() => parsePageParams({ page: bad }), bad).toThrow(RangeError);
    expect(() => parsePageParams({ limit: 'x' })).toThrow(RangeError);
    expect(() => parsePageParams({ page: '9007199254740991' })).toThrow(RangeError);
  });
  it('ページ情報: 総ページ数・次/前のページの有無', () => {
    expect(pageMeta(95, { page: 2, limit: 20 })).toEqual({ total: 95, page: 2, limit: 20, totalPages: 5, hasNext: true, hasPrev: true });
    expect(pageMeta(95, { page: 5, limit: 20 }).hasNext).toBe(false);
    expect(pageMeta(0, { page: 1, limit: 20 })).toEqual({ total: 0, page: 1, limit: 20, totalPages: 1, hasNext: false, hasPrev: false });
  });
  it('カーソル: 日本語を含む値も往復でき、URL に安全な文字だけになる', () => {
    const c = encodeCursor({ id: '日本語', n: 1 });
    expect(c).toMatch(/^[A-Za-z0-9_-]+$/);
    const isCur = (v: unknown): v is { id: string; n: number } => typeof v === 'object' && v !== null && typeof (v as { id?: unknown }).id === 'string';
    expect(decodeCursor(c, isCur)).toEqual({ id: '日本語', n: 1 });
  });
  it('カーソルが無ければ null。壊れた・型の違う・長すぎるカーソルは拒否する', () => {
    const any = (_v: unknown): _v is unknown => true;
    expect(decodeCursor(null, any)).toBeNull();
    expect(decodeCursor('', any)).toBeNull();
    expect(() => decodeCursor('***', any)).toThrow(RangeError);
    expect(() => decodeCursor('bm90LWpzb24', any)).toThrow(RangeError); // "not-json"
    expect(() => decodeCursor(encodeCursor({ a: 1 }), (v): v is string => typeof v === 'string')).toThrow(RangeError);
    expect(() => decodeCursor('a'.repeat(1025), any)).toThrow(RangeError);
  });
  it('limit+1 件から次ページの有無を判定し、最後の項目から次のカーソルを作る', () => {
    const r = sliceWithCursor([1, 2, 3], 2, (last) => ({ last }));
    expect(r.items).toEqual([1, 2]);
    expect(decodeCursor(r.nextCursor, (v): v is { last: number } => true)).toEqual({ last: 2 });
    expect(sliceWithCursor([1, 2], 2, (x) => x).nextCursor).toBeNull();
    expect(sliceWithCursor([], 2, (x) => x)).toEqual({ items: [], nextCursor: null });
  });
});
