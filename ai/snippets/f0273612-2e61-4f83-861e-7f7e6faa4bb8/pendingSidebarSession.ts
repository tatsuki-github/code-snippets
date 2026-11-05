/**
 * 楽観的にサイドバーへ載せた sessionId を追跡する。
 * saveSession 成功で unsaved は外れるが、一覧 API が遅延すると絶対置換で行が消えるため、
 * API 一覧に現れるまで pending として保持する。
 *
 * sessionStorage を使い、ワークスペース切替のフルリロード後も短時間維持する。
 */

const STORAGE_KEY = 'narekomu.pendingSidebarSessionIds';
const MAX_TRACKED = 50;

function readIds(): string[] {
  if (typeof sessionStorage === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

function writeIds(ids: string[]): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(ids.slice(-MAX_TRACKED)));
  } catch {
    // quota / private mode
  }
}

/** サイドバー楽観行として登録（一覧 API 反映待ち） */
export function markPendingSidebarSession(sessionId: string): void {
  if (!sessionId) return;
  const ids = readIds().filter((id) => id !== sessionId);
  ids.push(sessionId);
  writeIds(ids);
}

/** 一覧 API に現れたとき（または不要になったとき）に解除 */
export function clearPendingSidebarSession(sessionId: string): void {
  if (!sessionId) return;
  writeIds(readIds().filter((id) => id !== sessionId));
}

export function isPendingSidebarSession(sessionId: string): boolean {
  if (!sessionId) return false;
  return readIds().includes(sessionId);
}

/** 一覧 API に含まれた ID の pending をまとめて解除 */
export function clearPendingSidebarSessionsSeenInApi(sessionIds: Iterable<string>): void {
  const toClear = new Set(
    [...sessionIds].filter((id): id is string => typeof id === 'string' && id.length > 0),
  );
  if (toClear.size === 0) return;
  writeIds(readIds().filter((id) => !toClear.has(id)));
}

/** テスト用: 追跡状態をクリア */
export function __resetPendingSidebarSessionsForTests(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
