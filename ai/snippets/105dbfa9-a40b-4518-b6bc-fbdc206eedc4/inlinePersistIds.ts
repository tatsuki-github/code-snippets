/**
 * モデル比較など並列リクエスト用: ユーザー行の冪等キーとアシスタント＋コスト行のキーを分離する。
 * `userMessageClientRequestId` 未指定時は従来どおり `clientRequestId` のみ（後方互換）。
 */
export function resolveUserMessageClientRequestId(body: {
  clientRequestId?: string;
  userMessageClientRequestId?: string;
}): string | undefined {
  const userId = body.userMessageClientRequestId?.trim();
  if (userId) {
    return userId;
  }
  const base = body.clientRequestId?.trim();
  return base || undefined;
}

/**
 * 再生成・モデル比較など: アシスタント行の冪等キーとコスト行のキーを分離する。
 * `assistantClientRequestId` 未指定時は従来どおり `clientRequestId` のみ（後方互換）。
 */
export function resolveAssistantClientRequestId(body: {
  clientRequestId?: string;
  assistantClientRequestId?: string;
}): string | undefined {
  const assistantId = body.assistantClientRequestId?.trim();
  if (assistantId) {
    return assistantId;
  }
  const base = body.clientRequestId?.trim();
  return base || undefined;
}
