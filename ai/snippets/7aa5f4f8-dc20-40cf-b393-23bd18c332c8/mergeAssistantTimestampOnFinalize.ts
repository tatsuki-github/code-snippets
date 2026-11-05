/**
 * finalizeAssistantMessage 用: 再生成時は一覧 API の lastMessageTimestamp（最終メッセージの timestamp）が
 * 古いまま残らないよう、常に現在時刻を使う。通常送信は従来どおり patch / 既存を優先する。
 */
export function mergeAssistantTimestampOnFinalize(params: {
  isRegenerate: boolean;
  patchTimestamp: string | undefined;
  baseTimestamp: string | undefined;
  nowLocale: string;
}): string {
  if (params.isRegenerate) {
    return params.nowLocale;
  }
  if (params.patchTimestamp !== undefined) {
    return params.patchTimestamp;
  }
  return params.baseTimestamp ?? params.nowLocale;
}
