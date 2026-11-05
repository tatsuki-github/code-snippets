/**
 * 同一セッションへの saveSession を直列化し、early persist が final より後に完了して
 * 薄いスナップショットで Cosmos を上書きするのを防ぐ。
 * 削除済み sessionId のタスクは実行をスキップする。
 */

export type SessionPersistEnqueueOptions = {
  sessionId?: string;
};

export type SessionPersistEnqueue = <T>(
  task: () => Promise<T>,
  options?: SessionPersistEnqueueOptions,
) => Promise<T>;

export type CreateSessionPersistQueueOptions = {
  /** true のとき当該 session への永続タスクをスキップ（削除済みガード） */
  isSessionBlocked?: (sessionId: string) => boolean;
  /** スキップ時に返す値。未指定時は task を呼ばず Promise.reject はせず undefined 相当を解決しないため generic が必要 */
  onBlocked?: <T>(sessionId: string) => T | Promise<T>;
};

export function createSessionPersistQueue(
  queueOptions: CreateSessionPersistQueueOptions = {},
): SessionPersistEnqueue {
  let chain: Promise<void> = Promise.resolve();
  return function enqueueSessionPersist<T>(
    task: () => Promise<T>,
    options?: SessionPersistEnqueueOptions,
  ): Promise<T> {
    const sessionId = options?.sessionId;
    const run = chain.then(
      async () => {
        if (
          sessionId &&
          queueOptions.isSessionBlocked?.(sessionId)
        ) {
          if (queueOptions.onBlocked) {
            return queueOptions.onBlocked<T>(sessionId);
          }
          // 呼び出し側がスキップ結果を使わない場合のフォールバック
          return undefined as T;
        }
        return task();
      },
      async () => {
        if (
          sessionId &&
          queueOptions.isSessionBlocked?.(sessionId)
        ) {
          if (queueOptions.onBlocked) {
            return queueOptions.onBlocked<T>(sessionId);
          }
          return undefined as T;
        }
        return task();
      },
    );
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}
