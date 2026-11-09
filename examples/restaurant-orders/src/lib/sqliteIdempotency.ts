import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './sqliteDb';

/**
 * 冪等性キー（Idempotency-Key）の SQLite 版。注文・決済のように「通信の再送で二重に実行されてはいけない」処理向け。
 * 処理（fn）の実行とキー・結果の記録が同じトランザクションなので、処理が成功したときだけ記録され、失敗すれば記録も戻る（再試行できる）。
 * メモリ版（idempotency.ts）と違い、再起動・複数プロセスをまたいで効く。戻り値は JSON で保存できる値にすること。
 */
export const IDEMPOTENCY_SQL = `CREATE TABLE IF NOT EXISTS idempotency_keys (
  scope TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL, response TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (scope, key)
)`;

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

export function sqliteIdempotency(db: DatabaseSync, o: { ttlMs?: number; now?: () => number } = {}) {
  const ttl = o.ttlMs ?? 24 * 60 * 60 * 1000;
  const now = o.now ?? Date.now;
  return {
    /**
     * 同じ scope + key で、同じ fingerprint なら保存済みの結果を返す（fn は実行しない）。fingerprint が違えば IdempotencyConflictError。
     * scope には利用者 ID やテナント ID を渡す（キーはクライアントが決める値なので、scope なしだと他人の結果を受け取れてしまう）。
     * fn は同期関数。中で transaction() を使ってもよい（入れ子は SAVEPOINT になる）。
     */
    run<T>(scope: string, key: string, fingerprint: string, fn: () => T): { value: T; replayed: boolean } {
      if (!key || key.length > 255 || !scope) throw new RangeError('invalid idempotency key or scope');
      return transaction(db, () => {
        const hit = db.prepare('SELECT fingerprint, response, created_at AS createdAt FROM idempotency_keys WHERE scope = ? AND key = ?').get(scope, key) as { fingerprint: string; response: string; createdAt: number } | undefined;
        if (hit && hit.createdAt + ttl > now()) {
          if (hit.fingerprint !== fingerprint) throw new IdempotencyConflictError();
          return { value: JSON.parse(hit.response) as T, replayed: true };
        }
        const value = fn();
        const json = JSON.stringify(value ?? null);
        db.prepare('INSERT INTO idempotency_keys (scope, key, fingerprint, response, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (scope, key) DO UPDATE SET fingerprint = excluded.fingerprint, response = excluded.response, created_at = excluded.created_at').run(scope, key, fingerprint, json, now());
        return { value, replayed: false };
      });
    },
    /** 期限切れのキーを削除する（定期実行する）。削除件数を返す。 */
    purgeExpired(): number {
      return Number(db.prepare('DELETE FROM idempotency_keys WHERE created_at <= ?').run(now() - ttl).changes);
    },
  };
}
