import { describe, expect, it } from 'vitest';
import { estimateTokens, trimHistory, truncateMiddle } from './tokenBudget';

const m = (role: 'user' | 'assistant', ch: string) => ({ role, content: ch.repeat(40) }); // 1 件 = 10 + 4 = 14 トークン
const hist = [m('user', 'a'), m('assistant', 'b'), m('user', 'c'), m('assistant', 'd')];

describe('tokenBudget', () => {
  it('概算: 半角は 4 文字 1 トークン、それ以外は 1 文字 1.1 トークン（切り上げ）', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcdefgh')).toBe(2);
    expect(estimateTokens('あい')).toBe(3);
    expect(estimateTokens('abあ')).toBe(2);
  });
  it('予算に収まる分だけ、新しい側から残す', () => {
    expect(trimHistory(hist, 30).map((x) => x.content[0])).toEqual(['c', 'd']);
    expect(trimHistory(hist, 1000)).toEqual(hist);
  });
  it('先頭が assistant になるときは user から始まるよう落とす（Messages API の要件）', () => {
    expect(trimHistory(hist, 45).map((x) => x.content[0])).toEqual(['c', 'd']);
  });
  it('keepFirst: 先頭の 1 件を常に残し、その分の予算を差し引く', () => {
    expect(trimHistory(hist, 45, { keepFirst: true }).map((x) => x.content[0])).toEqual(['a', 'c', 'd']);
  });
  it('予算が小さすぎても、最新の 1 件は返す。空なら空', () => {
    expect(trimHistory(hist, 1).map((x) => x.content[0])).toEqual(['d']);
    expect(trimHistory([], 100)).toEqual([]);
  });
  it('入力の配列は変更しない', () => {
    const copy = [...hist];
    trimHistory(hist, 30);
    expect(hist).toEqual(copy);
  });
  it('中央省略: 収まれば原文のまま。超えたら先頭と末尾を残して指定の長さにする', () => {
    expect(truncateMiddle('abcde', 10)).toBe('abcde');
    expect(truncateMiddle('abcdefghij', 5, '…')).toBe('ab…ij');
    expect(truncateMiddle('abcdefghij', 6, '…')).toBe('abc…ij');
  });
  it('中央省略は、絵文字などのサロゲートペアを壊さず、マーカーより小さい上限でもマーカーだけを返す', () => {
    const r = truncateMiddle('😀'.repeat(6), 4, '…');
    expect([...r]).toHaveLength(4);
    expect(r).toBe('😀😀…😀');
    expect(truncateMiddle('abcdefghij', 0, '…')).toBe('…');
  });
});
