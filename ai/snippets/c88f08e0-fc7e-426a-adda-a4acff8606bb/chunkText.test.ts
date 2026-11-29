import { describe, expect, it } from 'vitest';
import { chunkText } from './chunkText';

describe('chunkText', () => {
  it('空・空白だけなら 0 件、短ければ 1 件（位置は元の文字列上）', () => {
    expect(chunkText('')).toEqual([]);
    expect(chunkText('  \n ')).toEqual([]);
    expect(chunkText('こんにちは。')).toEqual([{ text: 'こんにちは。', start: 0, end: 6 }]);
    expect(chunkText('  hello')).toEqual([{ text: 'hello', start: 2, end: 7 }]);
  });
  it('長文は文末で区切り、各チャンクは最大文字数以内。位置は元の文字列と一致し、隣とは重なる', () => {
    const text = 'これは文です。'.repeat(30);
    const chunks = chunkText(text, { maxChars: 50, overlap: 10 });
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) {
      expect(c.text.length).toBeLessThanOrEqual(50);
      expect(text.slice(c.start, c.end)).toBe(c.text);
      expect(c.text.endsWith('。')).toBe(true);
    }
    expect(chunks[0]!.start).toBe(0);
    expect(chunks.at(-1)!.end).toBe(text.length);
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i]!.start).toBeLessThan(chunks[i - 1]!.end); // オーバーラップ
      expect(chunks[i]!.start).toBeGreaterThan(chunks[i - 1]!.start); // 必ず前進
    }
  });
  it('段落（空行）を文の切れ目より優先する', () => {
    const text = 'A'.repeat(30) + '\n\n' + 'B'.repeat(30);
    expect(chunkText(text, { maxChars: 40, overlap: 0 }).map((c) => c.text)).toEqual(['A'.repeat(30), 'B'.repeat(30)]);
  });
  it('区切りの無い長い文字列は、最大文字数で強制的に分割しても全体を網羅する', () => {
    const text = 'x'.repeat(100);
    const chunks = chunkText(text, { maxChars: 30, overlap: 0 });
    expect(chunks.map((c) => c.text.length)).toEqual([30, 30, 30, 10]);
  });
  it('サロゲートペア（絵文字）の途中では切らない', () => {
    const chunks = chunkText('😀'.repeat(40), { maxChars: 11, overlap: 3 });
    expect(chunks.length).toBeGreaterThan(1);
    // 対にならない上位・下位サロゲートが無い
    for (const c of chunks) expect(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(c.text)).toBe(false);
  });
  it('不正な最大文字数・オーバーラップは拒否する', () => {
    expect(() => chunkText('x', { maxChars: 5 })).toThrow(RangeError);
    expect(() => chunkText('x', { maxChars: 20, overlap: 10 })).toThrow(RangeError);
    expect(() => chunkText('x', { maxChars: 20, overlap: -1 })).toThrow(RangeError);
    expect(() => chunkText('x', { maxChars: 20.5 })).toThrow(RangeError);
  });
});
