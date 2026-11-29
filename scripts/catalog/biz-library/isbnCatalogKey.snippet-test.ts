import { describe, expect, it } from 'vitest';
import { normalizeIsbn13 } from './isbnCatalogKey';

describe('normalizeIsbn13', () => {
  it('ISBN-10 を ISBN-13（978 始まり）へ。ハイフン・空白・X の検査桁に対応', () => {
    expect(normalizeIsbn13('0306406152')).toBe('9780306406157');
    expect(normalizeIsbn13('0-306-40615-2')).toBe('9780306406157');
    expect(normalizeIsbn13('0 306 40615 2')).toBe('9780306406157');
    expect(normalizeIsbn13('1-86197-271-7')).toBe('9781861972712');
    expect(normalizeIsbn13('0-9752298-0-X')).toBe('9780975229804');
    expect(normalizeIsbn13('0-9752298-0-x')).toBe('9780975229804'); // 小文字の x
  });
  it('ISBN-13 はそのまま（正規化のみ）。同じ本の 10 桁と 13 桁が同じキーになる', () => {
    expect(normalizeIsbn13('978-0-306-40615-7')).toBe('9780306406157');
    expect(normalizeIsbn13('9780306406157')).toBe(normalizeIsbn13('0306406152'));
    expect(normalizeIsbn13('979-10-90636-07-1')).toBe('9791090636071'); // 979 始まり
  });
  it('検査桁の誤り・形式の誤りは SyntaxError', () => {
    expect(() => normalizeIsbn13('0306406153')).toThrow(SyntaxError); // ISBN-10 の検査桁
    expect(() => normalizeIsbn13('9780306406158')).toThrow(SyntaxError); // ISBN-13 の検査桁
    for (const bad of ['', '123', 'abcdefghij', '9770306406157', '978030640615', '97803064061570', '9790306406150']) expect(() => normalizeIsbn13(bad), bad).toThrow(SyntaxError);
  });
});
