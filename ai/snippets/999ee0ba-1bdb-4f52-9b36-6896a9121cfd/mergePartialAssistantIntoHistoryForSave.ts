/**
 * 中断直後の保存用: React の session スナップショットが追いつかない場合でも、
 * ストリームで蓄積した最新のアシスタント本文を履歴の最終ターンに反映する。
 */
export function mergePartialAssistantIntoHistoryForSave<
  T extends { response?: string; responseTimestamp?: string },
>(history: T[], partialAssistantText: string, responseTimestampFallback: string): T[] {
  const trimmed = partialAssistantText.trim();
  if (!history.length || !trimmed) {
    return history;
  }
  const lastIdx = history.length - 1;
  return history.map((h, i) =>
    i === lastIdx
      ? {
          ...h,
          response: partialAssistantText,
          responseTimestamp: h.responseTimestamp || responseTimestampFallback,
        }
      : h,
  );
}
