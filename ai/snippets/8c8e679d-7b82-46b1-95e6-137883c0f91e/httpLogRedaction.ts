import type { IncomingHttpHeaders } from 'http';

/** ログにそのまま出さないリクエストヘッダー（小文字で比較） */
const SENSITIVE_HEADER_NAMES = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'proxy-authorization',
  'x-api-key',
  'x-auth-token',
  'x-access-token',
  'x-csrf-token',
  'x-xsrf-token',
  'x-amz-security-token',
  'x-goog-iap-jwt-assertion',
]);

/**
 * 構造化ログ用に HTTP リクエストヘッダーをコピーし、機微値をマスクする。
 */
export function redactIncomingHttpHeadersForLog(headers: IncomingHttpHeaders): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (SENSITIVE_HEADER_NAMES.has(lower)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * 構造化ログ用に Cookie オブジェクトをコピーし、値をマスクする（キー名のみ判別可能）。
 */
export function redactCookiesForLog(
  cookies: Record<string, string | undefined> | undefined,
): Record<string, string> {
  if (!cookies) return {};
  const out: Record<string, string> = {};
  for (const key of Object.keys(cookies)) {
    out[key] = '[REDACTED]';
  }
  return out;
}
