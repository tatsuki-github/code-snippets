import { describe, expect, it } from 'vitest';
import { escapeLike, parseFilters, parseSort } from './listQuery';

const allowed = ['createdAt', 'name', 'price'];

describe('listQuery', () => {
  it('並び順: - は降順、+ や無印は昇順。複数列はカンマ区切り', () => {
    expect(parseSort('-createdAt,name', allowed)).toEqual([{ field: 'createdAt', direction: 'desc' }, { field: 'name', direction: 'asc' }]);
    expect(parseSort('+price', allowed)).toEqual([{ field: 'price', direction: 'asc' }]);
  });
  it('許可リストにない列は例外（ORDER BY への注入を防ぐ）', () => {
    expect(() => parseSort('name;drop table x', allowed)).toThrow(RangeError);
    expect(() => parseSort('-password', allowed)).toThrow('password');
  });
  it('同じ列の重複は最初だけ。5 列までに制限。空なら既定の並び', () => {
    expect(parseSort('name,-name', allowed)).toEqual([{ field: 'name', direction: 'asc' }]);
    const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    expect(parseSort(many.join(','), many)).toHaveLength(5);
    const fallback = [{ field: 'createdAt', direction: 'desc' as const }];
    expect(parseSort(undefined, allowed, fallback)).toBe(fallback);
    expect(parseSort(' , ', allowed, fallback)).toBe(fallback);
    expect(parseSort(null, allowed)).toEqual([]);
  });
  it('絞り込み: 型に従って値を取り出す。未定義のキーと空の値は無視', () => {
    const r = parseFilters(
      { q: 'abc', age: '20', ok: 'true', off: '0', since: '2026-02-28', status: 'open', unknown: 'x', empty: '' },
      { q: 'string', age: 'number', ok: 'boolean', off: 'boolean', since: 'date', status: { enum: ['open', 'closed'] }, empty: 'string' },
    );
    expect(r).toEqual({ value: { q: 'abc', age: 20, ok: true, off: false, since: '2026-02-28', status: 'open' }, errors: [] });
  });
  it('型が合わない値は errors に集める（例外にしない）', () => {
    const r = parseFilters(
      { age: 'abc', ok: 'yes', since: '2026-02-30', status: 'weird', n2: '  ' },
      { age: 'number', ok: 'boolean', since: 'date', status: { enum: ['open', 'closed'] }, n2: 'number' },
    );
    expect(r.value).toEqual({});
    expect(r.errors).toEqual(['age: number expected', 'ok: boolean expected', 'since: YYYY-MM-DD expected', 'status: one of open|closed', 'n2: number expected']);
  });
  it('文字列は 200 文字までに切る', () => {
    expect((parseFilters({ q: 'x'.repeat(500) }, { q: 'string' }).value.q as string).length).toBe(200);
  });
  it('LIKE 検索用に % _ \\ をエスケープする', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
    expect(escapeLike('plain')).toBe('plain');
  });
});
