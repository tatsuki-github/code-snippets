/**
 * ユーザーが削除した sessionId をクライアント側で追跡する。
 * 削除後の delayed saveSession / 楽観サイドバー再注入 / abort 後の中断永続を抑止する。
 * sessionStorage で同一タブのリロード後も維持する。
 */

const STORAGE_KEY = 'narekomu.deletedChatSessionIds';
const MAX_TRACKED = 50;

/**
 * POST/PUT/PATCH sessions が削除 tombstone で拒否したときの error 文言。
 * backend `SESSION_SAVE_REJECTED_CLIENT_MESSAGE` と一致させること（削除オラクル緩和のため code は付けない）。
 */
export const SESSION_SAVE_REJECTED_CLIENT_MESSAGE = 'セッションを保存できません。';

/** 削除拒否 409 の body かどうか（他理由の 409 を soft-skip しない） */
export function isSessionSaveRejectedResponseBody(body: unknown): boolean {
  if (body == null || typeof body !== 'object') return false;
  const error = (body as { error?: unknown }).error;
  return error === SESSION_SAVE_REJECTED_CLIENT_MESSAGE;
}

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

/** 削除開始〜完了後の書き込み抑止対象として登録する */
export function markChatSessionDeleted(sessionId: string): void {
  if (!sessionId) return;
  const ids = readIds().filter((id) => id !== sessionId);
  ids.push(sessionId);
  writeIds(ids);
}

/** DELETE 失敗時など、誤って付けた抑止を戻す */
export function clearChatSessionDeleted(sessionId: string): void {
  if (!sessionId) return;
  writeIds(readIds().filter((id) => id !== sessionId));
}

export function isChatSessionDeleted(sessionId: string): boolean {
  if (!sessionId) return false;
  return readIds().includes(sessionId);
}

/**
 * 削除確定時のローカル掃除: 抑止登録 + pending / unsaved 解除。
 * 楽観サイドバー再注入と GET スキップ誤判定を防ぐ。
 */
export function applyLocalSessionDeletionCleanup(sessionId: string): void {
  if (!sessionId) return;
  markChatSessionDeleted(sessionId);
}

/**
 * サイドバー削除が「表示中会話」か。URL sessionId を正とする。
 * state 一致だけで active にしない（切替直後 URL≠state のときに誤って rotate / 表示クリアするのを防ぐ）。
 * state 一致は URL 未設定、または URL と state が同一のときのみ認める。
 */
export function isDeletingActiveChatSession(
  deletedSessionId: string,
  stateSessionId: string | null | undefined,
  urlSessionId: string | null | undefined,
): boolean {
  const deleted =
    typeof deletedSessionId === 'string' ? deletedSessionId.trim() : '';
  if (!deleted) return false;
  const stateId =
    typeof stateSessionId === 'string' ? stateSessionId.trim() : '';
  const urlId = typeof urlSessionId === 'string' ? urlSessionId.trim() : '';
  if (deleted === urlId) return true;
  if (deleted === stateId && (!urlId || urlId === stateId)) return true;
  return false;
}

/** テスト用 */
export function __resetDeletedChatSessionsForTests(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
