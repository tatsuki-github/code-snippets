/** ChatPage の SESSION_TITLE_MAX_LENGTH と一致 */
export const SESSION_TITLE_MAX_LENGTH = 15;

export const DEFAULT_NEW_SESSION_TITLE = '新しいチャット';

/**
 * サイドバー表示と揃える: 先頭行の本文をトリムし、最大15文字。
 * 空のときは既定タイトル。
 */
export function deriveSessionTitleFromUserContent(userContent: string): string {
  const firstLine = userContent.trim().split(/\r?\n/)[0]?.trim() ?? '';
  if (!firstLine) {
    return DEFAULT_NEW_SESSION_TITLE;
  }
  const sliced = firstLine.slice(0, SESSION_TITLE_MAX_LENGTH);
  return sliced || DEFAULT_NEW_SESSION_TITLE;
}

export function shouldRefreshDefaultSessionTitle(existingTitle: string | undefined): boolean {
  const t = (existingTitle ?? '').trim();
  return t === '' || t === DEFAULT_NEW_SESSION_TITLE;
}
