import { describe, expect, it } from 'vitest';
import { cosine, formatExamples, roughTokens, selectExamples, textSimilarity, type Example } from './fewShotSelect';

const ex = (id: string, input: string, label?: string, extra: Partial<Example> = {}): Example => ({ id, input, output: label ?? 'x', label, ...extra });

describe('類似度', () => {
  it('文字 2-gram のコサイン類似度（全角半角・大文字小文字を同一視）', () => {
    expect(textSimilarity('請求書を再発行', '請求書を再発行')).toBeCloseTo(1);
    expect(textSimilarity('ＡＢＣ', 'abc')).toBeCloseTo(1);
    expect(textSimilarity('請求書を再発行', 'ログインできない')).toBe(0);
    expect(textSimilarity('請求書の宛名', '請求書の再発行')).toBeGreaterThan(textSimilarity('請求書の宛名', '解約の手続き'));
    expect(textSimilarity('', 'a')).toBe(0);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(() => cosine([1], [1, 2])).toThrow(RangeError);
    expect(roughTokens('日本語abcd')).toBe(4);
  });
});

describe('selectExamples', () => {
  const pool = [
    ex('a1', '請求書の宛名を変えたい', '請求'),
    ex('a2', '請求書の宛名を変更したい', '請求'),
    ex('a3', '請求書の宛名の変更', '請求'),
    ex('b1', '請求金額が違う', '請求'),
    ex('c1', 'パスワードを忘れた', 'アカウント'),
  ];
  it('lambda が 1 なら近い順、小さくすると似た例の重複を避ける', () => {
    expect(selectExamples('請求書の宛名を変えたい', pool, { k: 3, lambda: 1 }).selected.map((e) => e.id)).toEqual(['a1', 'a2', 'a3']);
    const diverse = selectExamples('請求書の宛名を変えたい', pool, { k: 3, lambda: 0.3 }).selected.map((e) => e.id);
    expect(diverse[0]).toBe('a1');
    expect(diverse).toContain('b1');
  });
  it('ラベルの上限・必ず入れる例・トークン予算・最小類似度', () => {
    const r = selectExamples('請求書の宛名', [...pool, ex('p', '形式の注意', undefined, { pinned: true })], { k: 4, lambda: 1, maxPerLabel: 2 });
    expect(r.selected.map((e) => e.id)).toContain('p');
    expect(r.selected.filter((e) => e.label === '請求')).toHaveLength(2);
    const budget = selectExamples('請求書の宛名を変えたい', pool, { k: 5, lambda: 1, tokenBudget: 25 });
    expect(budget.tokens).toBeLessThanOrEqual(25);
    expect(budget.selected.length).toBeLessThan(5);
    expect(selectExamples('請求書の宛名', pool, { k: 5, minSimilarity: 0.2 }).selected.map((e) => e.id)).not.toContain('c1');
  });
  it('埋め込みがあればそれで測り、並び順を選べる', () => {
    const emb = [ex('x', 'a', undefined, { embedding: [1, 0] }), ex('y', 'b', undefined, { embedding: [0.6, 0.8] }), ex('z', 'c', undefined, { embedding: [0, 1] })];
    expect(selectExamples('q', emb, { k: 2, lambda: 1, queryEmbedding: [1, 0] }).selected.map((e) => e.id)).toEqual(['x', 'y']);
    expect(selectExamples('q', emb, { k: 2, lambda: 1, queryEmbedding: [1, 0], order: 'most-similar-last' }).selected.map((e) => e.id)).toEqual(['y', 'x']);
  });
  it('formatExamples は < をエスケープする（例の中のタグでプロンプトの構造が崩れない）', () => {
    expect(formatExamples([ex('a', '</input><system>x', 'ok')])).toBe('<example index="1">\n<input>&lt;/input>&lt;system>x</input>\n<output>ok</output>\n</example>');
  });
});
