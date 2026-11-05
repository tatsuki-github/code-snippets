/** 冪等性キー（Idempotency-Key）の実行ラッパー。二重送信・リトライ時に同じ処理を 2 回実行しない。メモリ実装（複数台構成では Redis/DB へ差し替え）。 */
export class IdempotencyConflictError extends Error {
  readonly status = 422;
  constructor() {
    super('Idempotency-Key was reused with a different request');
    this.name = 'IdempotencyConflictError';
  }
}

type Entry<T> = { fingerprint: string; expiresAt: number; promise: Promise<T> };

export function createIdempotency<T = unknown>(options: { ttlMs?: number; maxEntries?: number; now?: () => number } = {}) {
  const ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
  const maxEntries = options.maxEntries ?? 10_000;
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry<T>>();

  const sweep = () => {
    const t = now();
    for (const [k, e] of entries) if (e.expiresAt <= t) entries.delete(k);
    while (entries.size >= maxEntries) entries.delete(entries.keys().next().value as string); // 古い順に退避
  };

  return {
    /**
     * 同じ key + fingerprint（リクエスト内容のハッシュ等）なら結果を再利用する。実行中なら同じ Promise を待つ。
     * 失敗（例外）は記録しない: クライアントが同じキーで再試行できる。
     */
    async run(key: string, fingerprint: string, fn: () => Promise<T>): Promise<T> {
      if (!key || key.length > 255) throw new RangeError('invalid idempotency key');
      const hit = entries.get(key);
      if (hit && hit.expiresAt > now()) {
        if (hit.fingerprint !== fingerprint) throw new IdempotencyConflictError();
        return hit.promise;
      }
      sweep();
      const promise = fn();
      entries.set(key, { fingerprint, expiresAt: now() + ttlMs, promise });
      try {
        return await promise;
      } catch (e) {
        if (entries.get(key)?.promise === promise) entries.delete(key);
        throw e;
      }
    },
    size: () => entries.size,
  };
}
