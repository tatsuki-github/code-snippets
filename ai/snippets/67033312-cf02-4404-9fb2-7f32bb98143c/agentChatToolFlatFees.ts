/**
 * Web 検索 / Deep Research のフラット料金（USD）。
 * backend/src/utils/chatCost.ts の WEB_SEARCH_FLAT_USD / DEEP_RESEARCH_FLAT_USD と同値を維持する。
 */
export const WEB_SEARCH_FLAT_USD = { azure: 0.035, bedrock: 0.005 } as const;
export const DEEP_RESEARCH_FLAT_USD = { azure: 0.105, bedrock: 0.015 } as const;

export type AgentChatToolFlatFeeModelType = 'azure' | 'bedrock' | null;

export function resolveAgentChatToolFlatFeeModelType(
  modelType: 'azure' | 'bedrock' | null | undefined,
): AgentChatToolFlatFeeModelType {
  if (modelType === 'azure' || modelType === 'bedrock') {
    return modelType;
  }
  return null;
}

export function getWebSearchCost(modelType: AgentChatToolFlatFeeModelType): number {
  return modelType === 'bedrock' ? WEB_SEARCH_FLAT_USD.bedrock : WEB_SEARCH_FLAT_USD.azure;
}

export function getDeepResearchCost(modelType: AgentChatToolFlatFeeModelType): number {
  return modelType === 'bedrock' ? DEEP_RESEARCH_FLAT_USD.bedrock : DEEP_RESEARCH_FLAT_USD.azure;
}

export function getWebSearchCostForModelId(
  modelId: string,
  resolveModelType: (modelId: string) => 'azure' | 'bedrock' | null,
): number {
  return getWebSearchCost(resolveAgentChatToolFlatFeeModelType(resolveModelType(modelId)));
}

export function getDeepResearchCostForModelId(
  modelId: string,
  resolveModelType: (modelId: string) => 'azure' | 'bedrock' | null,
): number {
  return getDeepResearchCost(resolveAgentChatToolFlatFeeModelType(resolveModelType(modelId)));
}
