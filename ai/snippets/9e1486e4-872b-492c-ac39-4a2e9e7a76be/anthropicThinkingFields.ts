/** Opus 4.7 / 4.8 等は thinking.type.enabled 不可 → adaptive + output_config.effort が必須（4.8 は 4.7 と同様） */
export function usesAdaptiveAnthropicThinking(modelId: string): boolean {
  if (!modelId.includes('anthropic')) return false;
  if (modelId.includes('claude-opus-4-8')) return true;
  if (modelId.includes('claude-opus-4-7')) return true;
  if (modelId.includes('claude-opus-4-6')) return true;
  if (modelId.includes('claude-sonnet-4-6')) return true;
  return false;
}

/** Converse / Invoke 共通の Anthropic 拡張思考フィールド（v1 Functions と同じ分岐） */
export function buildAnthropicThinkingAdditionalFields(
  modelId: string,
  enableThinking: boolean | undefined,
  maxTokens: number
): Record<string, unknown> {
  if (!enableThinking || !modelId.includes('anthropic')) {
    return {};
  }
  const adaptiveThinking = usesAdaptiveAnthropicThinking(modelId);
  if (adaptiveThinking) {
    return {
      thinking: { type: 'adaptive', display: 'summarized' },
      output_config: { effort: 'high' },
      max_tokens: maxTokens,
    };
  }
  const minBudget = 1024;
  const maxBudget = Math.floor(maxTokens * 0.8);
  const defaultBudget = 16000;
  const thinkingBudgetTokens = Math.min(maxBudget, Math.max(minBudget, defaultBudget));
  return {
    thinking: { type: 'enabled', budget_tokens: thinkingBudgetTokens },
    max_tokens: maxTokens,
  };
}
