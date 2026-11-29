import { describe, expect, it } from 'vitest';
import { resolveJsonPointer } from './jsonPointer';

const doc = { a: { 'b/c': 1, 'm~n': 2, '': 3 }, arr: [10, 20], nul: null };

describe('jsonPointer', () => {
  it('RFC 6901 のエスケープ（~1 は /、~0 は ~）を解釈する', () => {
    expect(resolveJsonPointer(doc, '/a/b~1c')).toEqual({ found: true, value: 1 });
    expect(resolveJsonPointer(doc, '/a/m~0n')).toEqual({ found: true, value: 2 });
    expect(resolveJsonPointer(doc, '/a/')).toEqual({ found: true, value: 3 });
  });
  it('空のポインタは文書全体、null の値も見つかった扱い', () => {
    expect(resolveJsonPointer(doc, '')).toEqual({ found: true, value: doc });
    expect(resolveJsonPointer(doc, '/nul')).toEqual({ found: true, value: null });
  });
  it('配列は 10 進の添字だけ（先頭ゼロ・"-"・範囲外は見つからない）', () => {
    expect(resolveJsonPointer(doc, '/arr/1')).toEqual({ found: true, value: 20 });
    for (const p of ['/arr/2', '/arr/01', '/arr/-', '/arr/x']) expect(resolveJsonPointer(doc, p), p).toEqual({ found: false });
  });
  it('継承されたプロパティ（toString など）は見つからない', () => {
    expect(resolveJsonPointer(doc, '/a/toString')).toEqual({ found: false });
    expect(resolveJsonPointer(doc, '/__proto__')).toEqual({ found: false });
    expect(resolveJsonPointer(doc, '/nul/x')).toEqual({ found: false });
  });
  it('書式の誤り（先頭の / が無い・不正なエスケープ）は例外', () => {
    expect(() => resolveJsonPointer(doc, 'a')).toThrow(SyntaxError);
    expect(() => resolveJsonPointer(doc, '/a~2')).toThrow(SyntaxError);
    expect(() => resolveJsonPointer(doc, '/a~')).toThrow(SyntaxError);
  });
});
