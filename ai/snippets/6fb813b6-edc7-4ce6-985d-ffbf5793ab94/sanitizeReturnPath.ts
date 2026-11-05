/**
 * Allow only same-origin relative return paths (blocks open redirects).
 * Returns `pathname + search + hash` or null.
 * @param origin 比較に使う origin（例: window.location.origin）
 * @param isDisallowedPath サインイン画面など戻り先にしない pathname 判定（任意）
 */
export function sanitizeReturnPath(
  raw: string | null | undefined,
  origin: string,
  isDisallowedPath?: (pathname: string) => boolean,
): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) return null;

  try {
    const resolved = new URL(trimmed, origin);
    if (resolved.origin !== origin) return null;
    if (isDisallowedPath?.(resolved.pathname)) return null;
    const result = `${resolved.pathname}${resolved.search}${resolved.hash}`;
    // 正規化の結果 "//host" や "/\\host" になる入力（例: "/.//evil.com"）は、リダイレクト先として
    // プロトコル相対 URL と解釈され別オリジンへ飛ばされるため拒否する
    if (/^\/[\/\\]/.test(result)) return null;
    return result;
  } catch {
    return null;
  }
}
