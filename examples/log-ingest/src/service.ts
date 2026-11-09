import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { emptyState, flush, process, windowStart, type Closed, type Event, type State } from './lib/windowAgg';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
/** 1 分窓、30 秒までの遅れを許す */
export const OPTIONS = { windowMs: 60_000, latenessMs: 30_000 };

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const stateOf = (source: string): State => { const r = db.prepare('SELECT state FROM stream_state WHERE source = ?').get(source) as Row | undefined; return r ? (JSON.parse(r.state) as State) : emptyState(); };
  const saveState = (source: string, s: State) => db.prepare('INSERT INTO stream_state (source, state, updated_at) VALUES (?, ?, ?) ON CONFLICT (source) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at').run(source, JSON.stringify(s), now().toISOString());
  const iso = (ms: number) => new Date(ms).toISOString();
  /** 確定した窓を保存する。同じ窓がすでにあれば(再処理や順序の入れ替え)足し込んで revision を上げる。 */
  const saveClosed = (source: string, c: Closed) => {
    const prev = db.prepare('SELECT * FROM metrics WHERE source = ? AND key = ? AND window_start = ?').get(source, c.key, iso(c.start)) as Row | undefined;
    if (!prev) db.prepare('INSERT INTO metrics (source, key, window_start, window_end, count, sum, min, max) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(source, c.key, iso(c.start), iso(c.end), c.count, c.sum, c.min, c.max);
    else db.prepare('UPDATE metrics SET count = count + ?, sum = sum + ?, min = MIN(min, ?), max = MAX(max, ?), revision = revision + 1 WHERE source = ? AND key = ? AND window_start = ?').run(c.count, c.sum, c.min, c.max, source, c.key, iso(c.start));
  };

  /**
   * イベントの取り込み。batchId が同じなら二重に処理せず、前回の結果を返す(エージェントの再送)。
   * 遅れすぎたイベントは late_events に残す。重複・不正なイベントは数えて返す。
   */
  const ingest = (a: Actor, source: string, batchId: string, events: Event[]) => write(a, () => {
    const prev = db.prepare('SELECT summary FROM batches WHERE source = ? AND batch_id = ?').get(source, batchId) as Row | undefined;
    if (prev) return { ...JSON.parse(prev.summary), replayed: true };
    const r = process(stateOf(source), events, OPTIONS);
    saveState(source, r.state);
    for (const c of r.closed) saveClosed(source, c);
    for (const e of r.late) db.prepare('INSERT OR IGNORE INTO late_events (source, event_id, key, at, value) VALUES (?, ?, ?, ?, ?)').run(source, e.id, e.key, new Date(e.at).toISOString(), e.value);
    const summary = { accepted: events.length - r.late.length - r.duplicates.length - r.invalid.length, closedWindows: r.closed.length, late: r.late.length, duplicates: r.duplicates.length, invalid: r.invalid.length, watermark: r.state.watermark === null ? null : iso(r.state.watermark) };
    db.prepare('INSERT INTO batches (source, batch_id, summary, received_at) VALUES (?, ?, ?, ?)').run(source, batchId, JSON.stringify(summary), now().toISOString());
    return { ...summary, replayed: false };
  });
  /** 終わり(日次の締めなど): 未確定の窓をすべて確定する。 */
  const flushSource = (a: Actor, source: string) => write(a, () => {
    const r = flush(stateOf(source));
    saveState(source, r.state);
    for (const c of r.closed) saveClosed(source, c);
    return { closedWindows: r.closed.length };
  });
  /** 遅れたイベントを確定済みの窓へ足し込む(補正)。同じイベントは 1 回だけ。 */
  const reprocessLate = (a: Actor, source: string) => write(a, () => {
    let applied = 0;
    for (const e of db.prepare("SELECT * FROM late_events WHERE source = ? AND status = 'pending' ORDER BY at, event_id").all(source) as Row[]) {
      const start = windowStart(Date.parse(e.at), OPTIONS);
      saveClosed(source, { key: e.key, start, end: start + OPTIONS.windowMs, count: 1, sum: e.value, min: e.value, max: e.value });
      db.prepare("UPDATE late_events SET status = 'applied' WHERE source = ? AND event_id = ? AND key = ?").run(source, e.event_id, e.key);
      applied++;
    }
    return { applied };
  });
  const metrics = (source: string, q: { key?: string; from?: string; to?: string }) =>
    (db.prepare('SELECT key, window_start AS windowStart, window_end AS windowEnd, count, sum, min, max, revision FROM metrics WHERE source = ? AND (? IS NULL OR key = ?) AND window_start >= ? AND window_start < ? ORDER BY window_start, key')
      .all(source, q.key ?? null, q.key ?? null, q.from ?? '0000', q.to ?? '9999') as Row[]);
  const status = (source: string) => {
    const s = stateOf(source);
    return { source, watermark: s.watermark === null ? null : iso(s.watermark), openWindows: Object.keys(s.open).length, pendingLate: (db.prepare("SELECT COUNT(*) AS n FROM late_events WHERE source = ? AND status = 'pending'").get(source) as Row).n as number };
  };
  return { ingest, flushSource, reprocessLate, metrics, status };
}
