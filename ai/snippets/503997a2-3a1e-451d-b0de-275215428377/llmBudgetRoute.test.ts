import { describe, expect, it } from 'vitest';
import { selectLlmBudgetRoute } from './llmBudgetRoute';

// 単価は 1 トークンあたりのナノ通貨（整数）。cost = 入力トークン × 入力単価 + 最大出力トークン × 出力単価
const models = [
  { id: 'small', features: ['text'], context: 8_000, inputNano: 100, outputNano: 400 },
  { id: 'large', features: ['text', 'vision', 'tools'], context: 200_000, inputNano: 3_000, outputNano: 15_000 },
  { id: 'mid', features: ['text', 'tools'], context: 32_000, inputNano: 500, outputNano: 2_000 },
];
const req = (o: Partial<Parameters<typeof selectLlmBudgetRoute>[1]> = {}) => ({ features: ['text'], inputTokens: 1_000, maxOutputTokens: 500, maxNano: 10_000_000, ...o });

describe('selectLlmBudgetRoute（要件を満たす最も安いモデル）', () => {
  it('条件を満たす中で最も安いモデルを選び、見積もりを文字列で返す（small: 1,000×100 + 500×400 = 300,000）', () => {
    expect(selectLlmBudgetRoute(models, req())).toEqual({ id: 'small', estimateNano: '300000' });
  });
  it('必要な機能（tools・vision）を持つものに限る', () => {
    expect(selectLlmBudgetRoute(models, req({ features: ['text', 'tools'] }))!.id).toBe('mid'); // 500×1000 + 2000×500 = 1,500,000
    expect(selectLlmBudgetRoute(models, req({ features: ['vision'], maxNano: 20_000_000 }))!.id).toBe('large'); // 3,000×1,000 + 15,000×500 = 10,500,000
    expect(selectLlmBudgetRoute(models, req({ features: ['vision'] }))).toBeNull(); // 既定の予算 10,000,000 を超える
    expect(selectLlmBudgetRoute(models, req({ features: ['audio'] }))).toBeNull();
  });
  it('コンテキストに入らない（入力 + 最大出力 > context）モデルは除く。ちょうどは可', () => {
    expect(selectLlmBudgetRoute(models, req({ inputTokens: 7_501, maxOutputTokens: 500 }))!.id).toBe('mid'); // small は 8,001 > 8,000
    expect(selectLlmBudgetRoute(models, req({ inputTokens: 7_500, maxOutputTokens: 500 }))!.id).toBe('small'); // ちょうど 8,000
  });
  it('予算を超えるモデルは除く（ちょうどは可）。全部超えるなら null', () => {
    expect(selectLlmBudgetRoute(models, req({ maxNano: 300_000 }))!.id).toBe('small');
    expect(selectLlmBudgetRoute(models, req({ maxNano: 299_999 }))).toBeNull();
  });
  it('同じ費用なら id の辞書順で小さい方（結果が決定的）', () => {
    const tie = [{ id: 'b', features: [], context: 10_000, inputNano: 1, outputNano: 1 }, { id: 'a', features: [], context: 10_000, inputNano: 1, outputNano: 1 }];
    expect(selectLlmBudgetRoute(tie, req({ features: [] }))!.id).toBe('a');
  });
  it('巨大な値でも桁あふれしない（BigInt で計算）', () => {
    const big = [{ id: 'x', features: [], context: Number.MAX_SAFE_INTEGER, inputNano: Number.MAX_SAFE_INTEGER, outputNano: Number.MAX_SAFE_INTEGER }];
    expect(selectLlmBudgetRoute(big, { features: [], inputTokens: 1_000_000, maxOutputTokens: 1_000_000, maxNano: Number.MAX_SAFE_INTEGER })).toBeNull();
  });
  it('不正な予算・重複や不正なモデルは TypeError', () => {
    for (const bad of [{ inputTokens: -1 }, { maxOutputTokens: 0 }, { maxNano: 1.5 }, { inputTokens: Number.NaN }]) expect(() => selectLlmBudgetRoute(models, req(bad)), JSON.stringify(bad)).toThrow(TypeError);
    expect(() => selectLlmBudgetRoute([models[0]!, models[0]!], req())).toThrow(TypeError);
    expect(() => selectLlmBudgetRoute([{ ...models[0]!, id: '' }], req())).toThrow(TypeError);
    expect(() => selectLlmBudgetRoute([{ ...models[0]!, inputNano: -1 }], req())).toThrow(TypeError);
    expect(selectLlmBudgetRoute([], req())).toBeNull();
  });
});
