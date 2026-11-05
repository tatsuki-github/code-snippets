/**
 * インライン永続化のユーザー本文。クライアントの persistUserPreview（ベクトル拡張前の短文）を優先し、
 * 未指定・空文字はリクエスト上の最終 user 本文にフォールバックする。
 */
export function resolveUserContentForInlinePersist(
  persistUserPreview: string | undefined,
  fallbackFromRequest: string,
): string {
  if (typeof persistUserPreview === 'string' && persistUserPreview.length > 0) {
    return persistUserPreview;
  }
  return fallbackFromRequest;
}
