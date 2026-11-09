/** 冪等性キー（Idempotency-Key）の実行ラッパー。二重送信・リトライ時に同じ処理を 2 回実行しない。メモリ実装（複数台構成では Redis/DB へ差し替え）。 */
export class IdempotencyConflictError extends Error {
  readonly status = 422;
  readonly code = 'idempotency_key_reused';
  /** HTTP フレームワークがメッセージを利用者へ返してよい例外であることの印(httpApp は expose: true の 4xx をそのまま返す)。 */
  readonly expose = true;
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
     * scope には利用者 ID やテナント ID を渡す。キーはクライアントが決める値なので、scope なしだと別の利用者が同じキーで他人の結果を受け取れてしまう（認証済みの操作では必須）。
     */
    async run(rawKey: string, fingerprint: string, fn: () => Promise<T>, scope?: string): Promise<T> {
      if (!rawKey || rawKey.length > 255) throw new RangeError('invalid idempotency key');
      const key = scope === undefined ? rawKey : `${scope.length}:${scope}:${rawKey}`; // 長さ付きにして、scope とキーの境目をずらした衝突を防ぐ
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
