/**
 * コスト計算に関する定数とユーティリティ
 */

// モデル別の料金設定（$ per token 換算。Azure は /1K 表記から変換）
export const MODEL_PRICING = {
  'text-embedding-3-large': {
    input: 0.00013 / 1000,  // $0.00013 per 1K tokens
    output: 0.00013 / 1000   // 埋め込みAPIでは通常使用されない
  },
  'text-embedding-3-small': {
    input: 0.00002 / 1000,  // $0.00002 per 1K tokens
    output: 0.00002 / 1000
  },
  // Nova Multimodal Embeddings On-Demand (us-east-1): $0.135 / 1M tokens
  'amazon.nova-2-multimodal-embeddings-v1:0': {
    input: 0.135 / 1_000_000,
    output: 0.135 / 1_000_000
  }
} as const;

export type SupportedModel = keyof typeof MODEL_PRICING;

/**
 * トークン数からコストを計算する
 */
export function calculateCost(
  inputTokens: number,
  outputTokens: number,
  model: SupportedModel
): { inputCost: number; outputCost: number } {
  const pricing = MODEL_PRICING[model];
  
  const inputCost = Math.round(inputTokens * pricing.input * 1000000) / 1000000;
  const outputCost = Math.round(outputTokens * pricing.output * 1000000) / 1000000;
  
  return { inputCost, outputCost };
}

/**
 * 埋め込みAPI用のコスト計算（outputTokensは常に0）
 */
export function calculateEmbeddingCost(
  inputTokens: number,
  model: SupportedModel = 'text-embedding-3-large'
): { inputCost: number; outputCost: number } {
  return calculateCost(inputTokens, 0, model);
} 