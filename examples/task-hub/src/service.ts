import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { dueState, findDuplicates, normalizeTask, priorityScore, type PriorityMap, type RawTask, type StatusMap, type Task } from './lib/taskMerge';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; email: string; role: 'admin' | 'member' };
type Row = Record<string, any>;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const toTask = (r: Row): Task => ({ key: r.key, source: r.source, externalId: r.external_id, title: r.title, status: r.status, priority: r.priority, due: r.due, assignee: r.assignee, createdAt: r.created_at, updatedAt: r.updated_at, blockedBy: JSON.parse(r.blocked_by_json), url: r.url, warnings: JSON.parse(r.warnings_json) });
  const live = () => (db.prepare('SELECT * FROM tasks WHERE archived = 0 AND merged_into IS NULL').all() as Row[]).map(toTask);

  const setSource = (a: Actor, source: string, maps: { status: StatusMap; priority: PriorityMap }) => write(a, () => {
    adminOnly(a);
    const low = (m: Record<string, unknown>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k.trim().toLowerCase(), v]));
    db.prepare('INSERT INTO task_sources (source, status_map_json, priority_map_json) VALUES (?, ?, ?) ON CONFLICT (source) DO UPDATE SET status_map_json = excluded.status_map_json, priority_map_json = excluded.priority_map_json').run(source, JSON.stringify(low(maps.status)), JSON.stringify(low(maps.priority)));
    return { source };
  });
  /**
   * ツールからの同期(管理者・連携用)。外部 ID で更新または追加(何度送っても同じ)。mode=full なら、今回の送信に無いタスクを archived にする。
   * 未知の状態・優先度・不正な期限は既定にして warnings に残し、件数を返す
   */
  const sync = (a: Actor, source: string, tasks: RawTask[], mode: 'partial' | 'full' = 'partial') => write(a, () => {
    adminOnly(a);
    const s = db.prepare('SELECT * FROM task_sources WHERE source = ?').get(source) as Row | undefined;
    if (!s) throw new AppError('not_found', `連携元が登録されていません: ${source}`);
    const maps = { status: JSON.parse(s.status_map_json) as StatusMap, priority: JSON.parse(s.priority_map_json) as PriorityMap };
    const t = now().getTime(); let inserted = 0, updated = 0, warned = 0; const seen = new Set<string>();
    for (const raw of tasks) {
      if (raw.source !== source) throw new AppError('invalid', `連携元が違うタスクがあります: ${raw.source}`);
      const n = normalizeTask(raw, maps); seen.add(n.key); if (n.warnings.length) warned++;
      const prev = db.prepare('SELECT 1 FROM tasks WHERE key = ?').get(n.key);
      db.prepare(`INSERT INTO tasks (key, source, external_id, title, status, priority, due, assignee, created_at, updated_at, blocked_by_json, url, warnings_json, archived, synced_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        ON CONFLICT (key) DO UPDATE SET title = excluded.title, status = excluded.status, priority = excluded.priority, due = excluded.due, assignee = excluded.assignee, created_at = excluded.created_at, updated_at = excluded.updated_at, blocked_by_json = excluded.blocked_by_json, url = excluded.url, warnings_json = excluded.warnings_json, archived = 0, synced_at = excluded.synced_at`)
        .run(n.key, n.source, n.externalId, n.title, n.status, n.priority, n.due, n.assignee, n.createdAt, n.updatedAt, JSON.stringify(n.blockedBy.map((b) => (b.includes(':') ? b : `${source}:${b}`))), n.url, JSON.stringify(n.warnings), t);
      if (prev) updated++; else inserted++;
    }
    let archived = 0;
    if (mode === 'full') for (const r of db.prepare('SELECT key FROM tasks WHERE source = ? AND archived = 0').all(source) as Row[]) if (!seen.has(r.key)) { db.prepare('UPDATE tasks SET archived = 1 WHERE key = ?').run(r.key); archived++; }
    return { inserted, updated, archived, withWarnings: warned };
  });

  const scored = (tasks: Task[]) => {
    const t = now().getTime(); const blocking = new Map<string, number>();
    for (const x of live()) if (x.status !== 'done') for (const b of x.blockedBy) blocking.set(b, (blocking.get(b) ?? 0) + 1); // x は b に止められている → b は x を止めている
    return tasks.map((x) => ({ ...x, due_state: dueState(x.due, t), blocking: blocking.get(x.key) ?? 0, score: priorityScore(x, t, blocking.get(x.key) ?? 0) })).sort((p, q) => q.score - p.score || (p.key < q.key ? -1 : 1));
  };
  const view = (x: ReturnType<typeof scored>[number]) => ({ key: x.key, title: x.title, status: x.status, priority: x.priority, due: x.due, dueState: x.due_state.state, assignee: x.assignee, score: x.score, blocking: x.blocking, url: x.url, warnings: x.warnings });
  const list = (q: { assignee?: string; status?: string; source?: string; includeDone?: boolean }) =>
    scored(live().filter((x) => (q.assignee === undefined || x.assignee === q.assignee.trim().toLowerCase()) && (q.status === undefined || x.status === q.status) && (q.source === undefined || x.source === q.source) && (q.includeDone || q.status === 'done' || x.status !== 'done'))).map(view);
  /** 自分に割り当てられたタスク(メールアドレスの大文字小文字は問わない)。急ぎ順 */
  const mine = (a: Actor) => list({ assignee: a.email });
  const duplicates = () => findDuplicates(live(), { threshold: 0.8 });
  /** 重複をまとめる: duplicates の各タスクを keep の下に隠す(消さない)。すでにまとめた・自分自身・存在しないものは拒否 */
  const merge = (a: Actor, keep: string, dups: string[]) => write(a, () => {
    adminOnly(a);
    const get = (k: string) => db.prepare('SELECT * FROM tasks WHERE key = ?').get(k) as Row | undefined;
    const kr = get(keep); if (!kr) throw new AppError('not_found', `タスクが見つかりません: ${keep}`);
    if (kr.merged_into) throw new AppError('conflict', 'まとめ先がすでに別のタスクにまとめられています');
    for (const d of dups) { const r = get(d); if (!r) throw new AppError('not_found', `タスクが見つかりません: ${d}`); if (d === keep) throw new AppError('invalid', '自分自身にはまとめられません'); if (r.merged_into) throw new AppError('conflict', `すでにまとめ済みです: ${d}`); }
    for (const d of dups) db.prepare('UPDATE tasks SET merged_into = ? WHERE key = ?').run(keep, d);
    return { keep, merged: dups.length };
  });
  const unmerge = (a: Actor, key: string) => write(a, () => { adminOnly(a); const r = db.prepare('UPDATE tasks SET merged_into = NULL WHERE key = ? AND merged_into IS NOT NULL').run(key); if (r.changes !== 1) throw new AppError('not_found', 'まとめられていないタスクです'); return { key }; });
  return { setSource, sync, list, mine, duplicates, merge, unmerge };
}
