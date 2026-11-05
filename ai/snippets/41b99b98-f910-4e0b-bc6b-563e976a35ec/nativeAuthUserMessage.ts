export const NATIVE_AUTH_OTP_ERROR_MESSAGE =
  '確認コードが正しくないか、有効期限が切れています。もう一度入力してください。';

export const NATIVE_AUTH_USER_ALREADY_EXISTS_MESSAGE =
  'このメールアドレスは既に登録されています。';

export const NATIVE_AUTH_INVALID_OOB_MESSAGE = '確認コードが正しくありません。';

const JAPANESE_CHAR_PATTERN = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/;

function containsJapanese(text: string): boolean {
  return JAPANESE_CHAR_PATTERN.test(text);
}

function isOtpRelatedEnglish(text: string): boolean {
  const lowered = text.toLowerCase();
  return (
    text.includes('AADSTS50181') ||
    lowered.includes('unable to validate the otp') ||
    lowered.includes('otp') ||
    lowered.includes('verification code') ||
    lowered.includes('oob')
  );
}

function isEntraTechnicalEnglish(text: string): boolean {
  return text.includes('AADSTS') || text.includes('Trace ID') || text.includes('Correlation ID');
}

function messageFromEntraObject(data: Record<string, unknown>): string | null {
  const err = typeof data.error === 'string' ? data.error : '';
  if (err === 'user_already_exists') {
    return NATIVE_AUTH_USER_ALREADY_EXISTS_MESSAGE;
  }

  const sub = typeof data.suberror === 'string' ? data.suberror : '';
  if (sub === 'invalid_oob_value') {
    return NATIVE_AUTH_INVALID_OOB_MESSAGE;
  }

  const desc = typeof data.error_description === 'string' ? data.error_description.trim() : '';
  const msg = typeof data.message === 'string' ? data.message.trim() : '';
  const candidate = desc || msg;

  if (!candidate) {
    return null;
  }

  if (containsJapanese(candidate)) {
    return candidate;
  }

  if (isOtpRelatedEnglish(candidate) || isEntraTechnicalEnglish(candidate)) {
    return NATIVE_AUTH_OTP_ERROR_MESSAGE;
  }

  return null;
}

/**
 * Entra Native Auth のエラー応答または API message をユーザー向け日本語に正規化する。
 * Trace ID 等の技術情報は返さない。
 */
export function toNativeAuthUserMessage(data: unknown, fallback: string): string {
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (!trimmed) {
      return fallback;
    }
    if (containsJapanese(trimmed)) {
      return trimmed;
    }
    if (isOtpRelatedEnglish(trimmed) || isEntraTechnicalEnglish(trimmed)) {
      return NATIVE_AUTH_OTP_ERROR_MESSAGE;
    }
    return fallback;
  }

  if (typeof data === 'object' && data !== null) {
    const mapped = messageFromEntraObject(data as Record<string, unknown>);
    if (mapped) {
      return mapped;
    }
  }

  return fallback;
}
