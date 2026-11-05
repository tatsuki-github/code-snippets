/**
 * 削除後 24h 以内の遅延 upsert / インライン永続による「会話復活」を防ぐ tombstone。
 * Cosmos sessions コンテナに sessionId パーティションで格納する。
 */

export const SESSION_DELETION_TOMBSTONE_DOC_KIND = 'session-deletion-tombstone' as const;

/** Cosmos document id（partition key は sessionId） */
export const SESSION_DELETION_TOMBSTONE_ID = 'deletion-tombstone';

/** 削除後の書き戻し拒否ウィンドウ（秒） */
export const SESSION_DELETION_TOMBSTONE_TTL_SECONDS = 24 * 60 * 60;

export type SessionDeletionTombstone = {
  id: typeof SESSION_DELETION_TOMBSTONE_ID;
  sessionId: string;
  docKind: typeof SESSION_DELETION_TOMBSTONE_DOC_KIND;
  deletedAt: string;
  ttl: number;
};

export function isSessionDeletionTombstone(doc: unknown): doc is SessionDeletionTombstone {
  if (doc == null || typeof doc !== 'object') return false;
  const o = doc as Record<string, unknown>;
  return o.docKind === SESSION_DELETION_TOMBSTONE_DOC_KIND;
}

export function buildSessionDeletionTombstone(sessionId: string, deletedAt = new Date().toISOString()): SessionDeletionTombstone {
  return {
    id: SESSION_DELETION_TOMBSTONE_ID,
    sessionId,
    docKind: SESSION_DELETION_TOMBSTONE_DOC_KIND,
    deletedAt,
    ttl: SESSION_DELETION_TOMBSTONE_TTL_SECONDS,
  };
}

/**
 * POST /sessions クライアント向け汎用文言。
 * 削除有無を区別する code / 詳細メッセージは付けない（sessionId 推測のオラクル緩和）。
 */
export const SESSION_SAVE_REJECTED_CLIENT_MESSAGE = 'セッションを保存できません。';

/** upsert / POST が削除済み sessionId を書き戻そうとしたとき（サーバ内部用） */
export class SessionDeletedError extends Error {
  readonly code = 'SESSION_DELETED' as const;
  readonly sessionId: string;

  constructor(sessionId: string) {
    super(SESSION_SAVE_REJECTED_CLIENT_MESSAGE);
    this.name = 'SessionDeletedError';
    this.sessionId = sessionId;
  }
}

export function isSessionDeletedError(error: unknown): error is SessionDeletedError {
  return error instanceof SessionDeletedError;
}

/** list / find で会話文書のみに絞る（tombstone 混入対策） */
export function isConversationSessionDocument(doc: unknown): boolean {
  return !isSessionDeletionTombstone(doc);
}

/** Cosmos SQL: tombstone を一覧・単体取得から除外する断片 */
export const SESSION_LIST_EXCLUDE_TOMBSTONE_SQL =
  "(NOT IS_DEFINED(c.docKind) OR c.docKind != @sessionDeletionTombstoneKind)";
