import { describe, expect, it } from 'vitest';
import { batchAiDocumentPages } from './docAiPageBatches';

const p = (page: number, tokens: number, bytes = 10) => ({ page, tokens, bytes });
const budget = { pages: 3, tokens: 100, bytes: 1000 };

describe('docAiPageBatches', () => {
  it('ページ順を保ったまま、上限に収まる単位にまとめる', () => {
    expect(batchAiDocumentPages([p(1, 10), p(2, 10), p(3, 10), p(4, 10)], budget)).toEqual([
      { pages: [1, 2, 3], tokens: 30, bytes: 30 }, { pages: [4], tokens: 10, bytes: 10 },
    ]);
  });
  it('トークン数が超える手前で区切る（ちょうどは入る）', () => {
    expect(batchAiDocumentPages([p(1, 60), p(2, 40), p(3, 1)], budget).map((b) => b.pages)).toEqual([[1, 2], [3]]);
    expect(batchAiDocumentPages([p(1, 60), p(2, 41)], budget).map((b) => b.pages)).toEqual([[1], [2]]);
  });
  it('バイト数でも区切る', () => {
    expect(batchAiDocumentPages([p(1, 1, 600), p(2, 1, 600)], budget).map((b) => b.pages)).toEqual([[1], [2]]);
  });
  it('飛んだページ番号も許す（読み飛ばしたページがあっても順序が増えていればよい）。空なら空', () => {
    expect(batchAiDocumentPages([p(2, 1), p(5, 1)], budget)[0]!.pages).toEqual([2, 5]);
    expect(batchAiDocumentPages([], budget)).toEqual([]);
  });
  it('1 ページで上限を超える・順序の逆転や重複・不正な値は拒否する', () => {
    expect(() => batchAiDocumentPages([p(1, 101)], budget)).toThrow(RangeError);
    expect(() => batchAiDocumentPages([p(1, 1, 1001)], budget)).toThrow(RangeError);
    expect(() => batchAiDocumentPages([p(2, 1), p(1, 1)], budget)).toThrow(TypeError);
    expect(() => batchAiDocumentPages([p(1, 1), p(1, 1)], budget)).toThrow(TypeError);
    expect(() => batchAiDocumentPages([p(1, 0)], budget)).toThrow(TypeError);
    expect(() => batchAiDocumentPages([], { ...budget, pages: 0 })).toThrow(RangeError);
  });
});
