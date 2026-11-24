/**
 * トランザクショナル・アウトボックス（node:sqlite）: 業務データの更新と「送るべきイベント」を同じトランザクションで保存し、
 * 別の処理（リレー）が確実に外部（メール・Webhook・メッセージキュー）へ届ける。
 *
 * - DB 更新は成功したのにイベント送信だけ失敗した / 送ったのに DB が巻き戻った、というずれを防ぐ
 * - enqueue は呼び出し側のトランザクションの中で呼ぶ（commit されたイベントだけがリレーに見える）
 * - リレーは期限付きで行を借りる（claim）。処理中に落ちても期限が切れれば別のリレーが拾い直す（少なくとも 1 回の配送）
 * - 失敗は指数バックオフ（上限あり・ゆらぎ付き）で再試行し、maxAttempts を超えたら dead にする。dead は redrive で戻せる
 * - 同じ集約（注文 ID など）のイベントは作成順に送る（前のイベントが未送信なら後のイベントを借りない）
 * - 受け取り側の重複排除のため、各イベントの id を冪等キーとして送ること
 */

import type { DatabaseSync } from 'node:sqlite';

export interface OutboxEvent<P = unknown> {
  id: string;
  topic: string;
  aggregateId: string | null;
  payload: P;
  attempts: number;
  createdAt: number;
}

export interface OutboxOptions {
  table?: string;
  /** 借りた行の期限（ms）。この時間内に送り終わらない処理は別のリレーに拾い直される */
  leaseMs?: number;
  maxAttempts?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  now?: () => number;
  random?: () => number;
}

export function createOutbox(db: DatabaseSync, opts: OutboxOptions = {}) {
  const table = opts.table ?? 'outbox';
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) throw new RangeError(`invalid table name: ${table}`);
  const { leaseMs = 60_000, maxAttempts = 10, baseBackoffMs = 1000, maxBackoffMs = 3600_000 } = opts;
  const now = opts.now ?? Date.now;
  const random = opts.random ?? Math.random;

  db.exec(`CREATE TABLE IF NOT EXISTS ${table} (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    topic TEXT NOT NULL,
    aggregate_id TEXT,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'dead')),
    attempts INTEGER NOT NULL DEFAULT 0,
    available_at INTEGER NOT NULL,
    lease_owner TEXT,
    lease_until INTEGER,
    last_error TEXT,
    created_at INTEGER NOT NULL,
    sent_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS ${table}_ready ON ${table} (status, available_at);
  CREATE INDEX IF NOT EXISTS ${table}_aggregate ON ${table} (aggregate_id, seq) WHERE aggregate_id IS NOT NULL;`);

  const backoff = (attempts: number) => {
    const exp = Math.min(maxBackoffMs, baseBackoffMs * 2 ** Math.max(0, attempts - 1));
    return Math.round(exp * (0.5 + random() / 2)); // 50〜100% のゆらぎ（再試行が同時に集中しない）
  };

  return {
    /** 業務データの更新と同じトランザクションの中で呼ぶ */
    enqueue(topic: string, payload: unknown, { id = crypto.randomUUID(), aggregateId = null, delayMs = 0 }: { id?: string; aggregateId?: string | null; delayMs?: number } = {}): string {
      const t = now();
      db.prepare(`INSERT INTO ${table} (id, topic, aggregate_id, payload, available_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(id, topic, aggregateId, JSON.stringify(payload), t + delayMs, t);
      return id;
    },

    /** 送れる行を最大 limit 件借りる。同じ集約は古い順に 1 件ずつ */
    claim(owner: string, limit = 50): OutboxEvent[] {
      const t = now();
      db.exec('BEGIN IMMEDIATE');
      try {
        const rows = db.prepare(`
          SELECT o.seq, o.id, o.topic, o.aggregate_id, o.payload, o.attempts, o.created_at FROM ${table} o
          WHERE o.status = 'pending' AND o.available_at <= ? AND (o.lease_until IS NULL OR o.lease_until <= ?)
            AND (o.aggregate_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM ${table} p WHERE p.aggregate_id = o.aggregate_id AND p.seq < o.seq AND p.status = 'pending'))
          ORDER BY o.seq LIMIT ?`).all(t, t, limit) as { seq: number; id: string; topic: string; aggregate_id: string | null; payload: string; attempts: number; created_at: number }[];
        const lease = db.prepare(`UPDATE ${table} SET lease_owner = ?, lease_until = ? WHERE seq = ?`);
        for (const r of rows) lease.run(owner, t + leaseMs, r.seq);
        db.exec('COMMIT');
        return rows.map((r) => ({ id: r.id, topic: r.topic, aggregateId: r.aggregate_id, payload: JSON.parse(r.payload), attempts: r.attempts, createdAt: r.created_at }));
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },

    /** 送信成功。借りた本人で、期限内のときだけ確定する（期限切れなら別のリレーが送り直している可能性がある） */
    markSent(id: string, owner: string): boolean {
      const r = db.prepare(`UPDATE ${table} SET status = 'sent', sent_at = ?, lease_owner = NULL, lease_until = NULL WHERE id = ? AND status = 'pending' AND lease_owner = ?`).run(now(), id, owner);
      return Number(r.changes) === 1;
    },

    /** 送信失敗。再試行の時刻を決め、上限を超えたら dead にする */
    markFailed(id: string, owner: string, error: unknown): 'retry' | 'dead' | 'not_owner' {
      const row = db.prepare(`SELECT attempts FROM ${table} WHERE id = ? AND status = 'pending' AND lease_owner = ?`).get(id, owner) as { attempts: number } | undefined;
      if (!row) return 'not_owner';
      const attempts = row.attempts + 1;
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
      const dead = attempts >= maxAttempts;
      db.prepare(`UPDATE ${table} SET attempts = ?, status = ?, available_at = ?, last_error = ?, lease_owner = NULL, lease_until = NULL WHERE id = ?`).run(attempts, dead ? 'dead' : 'pending', now() + (dead ? 0 : backoff(attempts)), message, id);
      return dead ? 'dead' : 'retry';
    },

    /** dead になったイベントを再送の対象に戻す（原因を直した後に運用者が実行） */
    redrive(ids?: string[]): number {
      const t = now();
      if (ids) return ids.reduce((n, id) => n + Number(db.prepare(`UPDATE ${table} SET status = 'pending', attempts = 0, available_at = ? WHERE id = ? AND status = 'dead'`).run(t, id).changes), 0);
      return Number(db.prepare(`UPDATE ${table} SET status = 'pending', attempts = 0, available_at = ? WHERE status = 'dead'`).run(t).changes);
    },

    /** 送信済みの古い行を消す */
    purgeSent(olderThanMs: number): number {
      return Number(db.prepare(`DELETE FROM ${table} WHERE status = 'sent' AND sent_at < ?`).run(now() - olderThanMs).changes);
    },

    stats(): Record<'pending' | 'sent' | 'dead', number> {
      const out = { pending: 0, sent: 0, dead: 0 };
      for (const r of db.prepare(`SELECT status, count(*) AS n FROM ${table} GROUP BY status`).all() as { status: keyof typeof out; n: number }[]) out[r.status] = r.n;
      return out;
    },

    /** 1 回分のリレー処理: 借りて、送って、結果を記録する */
    async relayOnce(owner: string, send: (event: OutboxEvent) => Promise<void>, limit = 50) {
      const events = this.claim(owner, limit);
      const result = { sent: 0, retry: 0, dead: 0 };
      for (const ev of events) {
        try {
          await send(ev);
          if (this.markSent(ev.id, owner)) result.sent++;
        } catch (e) {
          const r = this.markFailed(ev.id, owner, e);
          if (r !== 'not_owner') result[r]++;
        }
      }
      return result;
    },
  };
}
