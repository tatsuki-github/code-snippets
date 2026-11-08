import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './sqliteDb';

/**
 * イベントソーシングの最小の保存層（SQLite）。状態を直接更新せず「起きたこと（イベント）」を追記専用で保存し、現在の状態はイベントを順に適用して求める。
 * - 楽観的同時実行制御: 追記時に「読んだときの版」を指定し、他の誰かが先に追記していたら ConcurrencyError（二重承認などを防ぐ）
 * - 冪等な追記: idempotencyKey が同じなら二重に追記せず、前回の結果を返す（通信の再送）
 * - スナップショット: 長いストリームの読み込みを速くする（なくても結果は同じ）
 * - プロジェクション: 全イベントを順に読んで参照用の表を作る。チェックポイントの更新と表の更新が同じトランザクションなので、途中で落ちても二重反映・欠落がない
 * イベントは更新も削除もしない（DB のトリガーでも禁止）。誤りの訂正は「訂正のイベント」を追記する。
 */
export const EVENT_STORE_SQL = `
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,                -- 全体で一意な追記順（プロジェクションが順に読む）
  stream_id TEXT NOT NULL, version INTEGER NOT NULL,    -- ストリーム内の通し番号（1 から。欠番なし）
  type TEXT NOT NULL, data TEXT NOT NULL CHECK (json_valid(data)), meta TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(meta)),
  idempotency_key TEXT, batch_size INTEGER,             -- 冪等キーは追記のまとまりの先頭イベントにだけ付け、まとまりの件数を持たせる
  at TEXT NOT NULL,
  UNIQUE (stream_id, version)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_events_idem ON events (stream_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
CREATE TABLE IF NOT EXISTS snapshots (stream_id TEXT PRIMARY KEY, version INTEGER NOT NULL, state TEXT NOT NULL CHECK (json_valid(state)));
CREATE TABLE IF NOT EXISTS projection_checkpoints (name TEXT PRIMARY KEY, seq INTEGER NOT NULL);`;

export type NewEvent = { type: string; data: unknown; meta?: Record<string, unknown> };
export type StoredEvent<D = unknown> = { seq: number; streamId: string; version: number; type: string; data: D; meta: Record<string, unknown>; at: string };
export class ConcurrencyError extends Error {
  constructor(public readonly streamId: string, public readonly expected: number | 'no_stream', public readonly actual: number) {
    super(`stream ${streamId}: expected version ${expected} but was ${actual}`);
    this.name = 'ConcurrencyError';
  }
}
type Row = { seq: number; stream_id: string; version: number; type: string; data: string; meta: string; at: string };
const toEvent = (r: Row): StoredEvent => ({ seq: r.seq, streamId: r.stream_id, version: r.version, type: r.type, data: JSON.parse(r.data), meta: JSON.parse(r.meta), at: r.at });

export function eventStore(db: DatabaseSync, o: { now?: () => Date; snapshotEvery?: number } = {}) {
  const now = o.now ?? (() => new Date());
  const current = (streamId: string) => (db.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM events WHERE stream_id = ?').get(streamId) as { v: number }).v;

  /**
   * 追記する。expectedVersion は「読んだときの版」（新規ストリームは 0）。実際の版と違えば ConcurrencyError。'any' は版を検査しない（衝突しても構わない記録だけに使う）。
   * idempotencyKey を付けると、同じキーでの再実行は何も追記せず、前回の結果（replayed: true）を返す。
   */
  function append(streamId: string, expectedVersion: number | 'any', events: readonly NewEvent[], opts: { idempotencyKey?: string } = {}): { version: number; seqs: number[]; replayed: boolean } {
    if (!streamId || streamId.length > 200) throw new RangeError('invalid streamId');
    if (events.length === 0 || events.length > 100) throw new RangeError('events must be 1..100');
    return transaction(db, () => {
      if (opts.idempotencyKey) {
        const first = db.prepare('SELECT version, batch_size FROM events WHERE stream_id = ? AND idempotency_key = ?').get(streamId, opts.idempotencyKey) as { version: number; batch_size: number } | undefined;
        if (first) {
          const rows = db.prepare('SELECT seq FROM events WHERE stream_id = ? AND version >= ? AND version < ? ORDER BY version').all(streamId, first.version, first.version + first.batch_size) as { seq: number }[];
          return { version: first.version + first.batch_size - 1, seqs: rows.map((r) => r.seq), replayed: true };
        }
      }
      const cur = current(streamId);
      if (expectedVersion !== 'any' && expectedVersion !== cur) throw new ConcurrencyError(streamId, expectedVersion, cur);
      const seqs: number[] = [];
      events.forEach((e, i) => {
        if (!/^[A-Za-z][A-Za-z0-9_.]{0,80}$/.test(e.type)) throw new RangeError(`invalid event type: ${e.type}`);
        const r = db.prepare('INSERT INTO events (stream_id, version, type, data, meta, idempotency_key, batch_size, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .run(streamId, cur + i + 1, e.type, JSON.stringify(e.data ?? null), JSON.stringify(e.meta ?? {}), i === 0 ? opts.idempotencyKey ?? null : null, i === 0 && opts.idempotencyKey ? events.length : null, now().toISOString());
        seqs.push(Number(r.lastInsertRowid));
      });
      return { version: cur + events.length, seqs, replayed: false };
    });
  }
  const read = (streamId: string, fromVersion = 1): StoredEvent[] => (db.prepare('SELECT * FROM events WHERE stream_id = ? AND version >= ? ORDER BY version').all(streamId, fromVersion) as Row[]).map(toEvent);
  const readAll = (afterSeq = 0, limit = 500): StoredEvent[] => (db.prepare('SELECT * FROM events WHERE seq > ? ORDER BY seq LIMIT ?').all(afterSeq, Math.min(limit, 5000)) as Row[]).map(toEvent);

  /** 現在の状態をイベントから組み立てる（reducer は副作用のない関数）。スナップショットがあればそこから続きだけを適用する。 */
  function load<S>(streamId: string, reducer: (state: S, e: StoredEvent) => S, initial: S): { state: S; version: number } {
    const snap = db.prepare('SELECT version, state FROM snapshots WHERE stream_id = ?').get(streamId) as { version: number; state: string } | undefined;
    let state = snap ? (JSON.parse(snap.state) as S) : initial;
    let version = snap?.version ?? 0;
    for (const e of read(streamId, version + 1)) { state = reducer(state, e); version = e.version; }
    if (o.snapshotEvery && version - (snap?.version ?? 0) >= o.snapshotEvery) {
      db.prepare('INSERT INTO snapshots (stream_id, version, state) VALUES (?, ?, ?) ON CONFLICT (stream_id) DO UPDATE SET version = excluded.version, state = excluded.state WHERE excluded.version > version').run(streamId, version, JSON.stringify(state));
    }
    return { state, version };
  }

  /**
   * プロジェクション（参照用の表）を最新にする。handler が参照用の表を更新し、そのトランザクションの中でチェックポイントも進めるので、
   * handler が例外を投げればイベントごと取り消され、再実行で同じ位置からやり直せる。処理した件数を返す。
   * reset を渡すと、チェックポイントを 0 に戻して表を作り直す（バグ修正後の再構築）。
   */
  function project(name: string, handler: (e: StoredEvent) => void, opts: { batch?: number; reset?: () => void } = {}): number {
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new RangeError('invalid projection name');
    if (opts.reset) transaction(db, () => { opts.reset!(); db.prepare('INSERT INTO projection_checkpoints (name, seq) VALUES (?, 0) ON CONFLICT (name) DO UPDATE SET seq = 0').run(name); });
    let total = 0;
    for (;;) {
      const n = transaction(db, () => {
        const seq = (db.prepare('SELECT seq FROM projection_checkpoints WHERE name = ?').get(name) as { seq: number } | undefined)?.seq ?? 0;
        const batch = readAll(seq, opts.batch ?? 200);
        for (const e of batch) handler(e);
        if (batch.length) db.prepare('INSERT INTO projection_checkpoints (name, seq) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET seq = excluded.seq').run(name, batch[batch.length - 1]!.seq);
        return batch.length;
      });
      total += n;
      if (n < (opts.batch ?? 200)) return total;
    }
  }
  return { append, read, readAll, load, project, version: current };
}
