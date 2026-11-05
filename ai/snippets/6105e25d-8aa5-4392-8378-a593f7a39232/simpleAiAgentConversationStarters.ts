/**
 * simple-ai-agent-v2 固有の会話スターターを扱うドメインロジック。
 * - 表示・保存ともに最大件数でキャップし、空文字は保持しない。
 */

/** 会話スターターの最大件数（既定スターターと同じ 4 件に揃える） */
export const MAX_CONVERSATION_STARTERS = 4;

/**
 * 会話スターター配列を正規化する。
 * 前後空白を除去し、空文字を取り除き、最大件数までに切り詰める。
 */
export function normalizeConversationStarters(
  input: readonly string[] | null | undefined,
): string[] {
  if (!input) {
    return [];
  }
  const trimmed: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string') {
      continue;
    }
    const value = item.trim();
    if (value.length === 0) {
      continue;
    }
    trimmed.push(value);
    if (trimmed.length >= MAX_CONVERSATION_STARTERS) {
      break;
    }
  }
  return trimmed;
}

/**
 * エージェント固有スターターを解決する。
 * 正規化後 1 件以上ならその配列、空なら null（＝既定スターターへフォールバック）。
 */
export function resolveAgentConversationStarters(
  agentStarters: readonly string[] | null | undefined,
): string[] | null {
  const normalized = normalizeConversationStarters(agentStarters);
  return normalized.length > 0 ? normalized : null;
}
