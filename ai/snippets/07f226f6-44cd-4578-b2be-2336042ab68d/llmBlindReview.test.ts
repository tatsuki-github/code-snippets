import { describe, expect, it } from 'vitest';
import { prepareBlindLlmReview } from './llmBlindReview';

const pair = [{ id: 'model-x', text: '回答 X' }, { id: 'model-y', text: '回答 Y' }] as const;

describe('llmBlindReview', () => {
  it('レビュアーには A / B の本文だけを見せ、どちらがどのモデルかは別の割り当てに分ける', async () => {
    const r = await prepareBlindLlmReview('rev1', 'case1', pair, 'secret-key');
    expect(Object.keys(r.review).sort()).toEqual(['A', 'B', 'caseId']);
    expect(JSON.stringify(r.review)).not.toContain('model-');
    const idByText: Record<string, string> = { '回答 X': 'model-x', '回答 Y': 'model-y' };
    expect(idByText[r.review.A]).toBe(r.assignment.A);
    expect(idByText[r.review.B]).toBe(r.assignment.B);
    expect(new Set([r.assignment.A, r.assignment.B])).toEqual(new Set(['model-x', 'model-y']));
  });
  it('同じレビュアー・ケース・鍵なら、毎回同じ並びになる（再読み込みで入れ替わらない）', async () => {
    const a = await prepareBlindLlmReview('rev1', 'case1', pair, 'k');
    const b = await prepareBlindLlmReview('rev1', 'case1', pair, 'k');
    expect(b).toEqual(a);
  });
  it('ケースやレビュアーによって、A に来るモデルがばらける（常に同じ側に置かない）', async () => {
    const firsts = new Set<string>();
    for (let i = 0; i < 40; i++) firsts.add((await prepareBlindLlmReview('rev1', 'case' + i, pair, 'k')).assignment.A);
    expect(firsts.size).toBe(2);
  });
  it('候補の ID の重複・空の本文・長すぎる本文・レビュアーやケースの未指定は拒否する', async () => {
    await expect(prepareBlindLlmReview('r', 'c', [pair[0], { ...pair[1], id: 'model-x' }], 'k')).rejects.toThrow('Invalid blind review pair');
    await expect(prepareBlindLlmReview('r', 'c', [pair[0], { id: 'y', text: '  ' }], 'k')).rejects.toThrow(TypeError);
    await expect(prepareBlindLlmReview('r', 'c', [pair[0], { id: 'y', text: 'x'.repeat(30_001) }], 'k')).rejects.toThrow(TypeError);
    await expect(prepareBlindLlmReview('', 'c', pair, 'k')).rejects.toThrow(TypeError);
    await expect(prepareBlindLlmReview('r', '', pair, 'k')).rejects.toThrow(TypeError);
  });
});
