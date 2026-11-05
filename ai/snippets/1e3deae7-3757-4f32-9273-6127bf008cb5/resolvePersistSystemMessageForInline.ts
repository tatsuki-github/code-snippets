/**
 * インライン永続リクエストに載せるシステム文（フッター編集内容のスナップショット）。
 * Cosmos の MENUS には systemPrompt が無いため、リロード復元はこのフィールド経由の保存に依存する。
 */
export function resolvePersistSystemMessageForInline(input: {
  simpleAiAgentInstructions: string | null | undefined;
  systemMessage: string;
}): string | undefined {
  const fromAgent =
    typeof input.simpleAiAgentInstructions === 'string' ? input.simpleAiAgentInstructions.trim() : '';
  if (fromAgent.length > 0) {
    return fromAgent;
  }
  const sm = typeof input.systemMessage === 'string' ? input.systemMessage.trim() : '';
  if (sm.length > 0) {
    return sm;
  }
  return undefined;
}
