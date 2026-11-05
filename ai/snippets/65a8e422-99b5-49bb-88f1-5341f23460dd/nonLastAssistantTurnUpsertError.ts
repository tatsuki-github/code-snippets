/** backend assertLastAssistantTurnUpsert と同一 */
export const NON_LAST_ASSISTANT_TURN_UPSERT_CODE = 'NON_LAST_ASSISTANT_TURN_UPSERT';
export const NON_LAST_ASSISTANT_TURN_UPSERT_MESSAGE =
  '最後の返答以外は再生成・更新できません';

/**
 * 途中ターン上書き拒否（API 400）か。
 * このときアシスタント本文をエラー文言で上書きせず、送信前の内容へ戻す。
 */
export function isNonLastAssistantTurnUpsertError(params: {
  errorData?: unknown;
  message?: string;
  error?: unknown;
}): boolean {
  const { errorData, message, error } = params;
  if (typeof message === 'string' && message.includes(NON_LAST_ASSISTANT_TURN_UPSERT_MESSAGE)) {
    return true;
  }
  if (error instanceof Error && error.message.includes(NON_LAST_ASSISTANT_TURN_UPSERT_MESSAGE)) {
    return true;
  }
  const details = (error as { details?: unknown } | null | undefined)?.details;
  if (payloadIndicatesNonLastUpsert(details) || payloadIndicatesNonLastUpsert(errorData)) {
    return true;
  }
  return false;
}

function payloadIndicatesNonLastUpsert(data: unknown): boolean {
  if (!data || typeof data !== 'object') {
    return false;
  }
  const record = data as Record<string, unknown>;
  if (record.code === NON_LAST_ASSISTANT_TURN_UPSERT_CODE) {
    return true;
  }
  if (typeof record.error === 'string' && record.error.includes(NON_LAST_ASSISTANT_TURN_UPSERT_MESSAGE)) {
    return true;
  }
  if (record.error && typeof record.error === 'object') {
    const errObj = record.error as Record<string, unknown>;
    if (errObj.code === NON_LAST_ASSISTANT_TURN_UPSERT_CODE) {
      return true;
    }
    if (
      typeof errObj.message === 'string' &&
      errObj.message.includes(NON_LAST_ASSISTANT_TURN_UPSERT_MESSAGE)
    ) {
      return true;
    }
  }
  return false;
}
