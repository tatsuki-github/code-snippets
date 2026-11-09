import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, isHoliday, toJstDate } from './lib/jpHolidays';
import { calendar, delayImpact, schedule, type Plan, type Task } from './lib/projectSchedule';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'manager' | 'supervisor' };
type Row = Record<string, any>;
const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const managerOnly = (a: Actor) => { if (a.role !== 'manager') throw new AppError('forbidden', '工程の変更は管理者のみです'); };
  const site = (id: number) => { const r = db.prepare('SELECT * FROM sites WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '現場が見つかりません'); return r; };

  /** 現場の稼働日: 日曜・祝日・休工日を除く。土曜は現場の設定による。 */
  const workdayFn = (s: Row) => {
    const closed = new Set((db.prepare('SELECT date FROM closures WHERE site_id = ?').all(s.id) as Row[]).map((r) => r.date));
    return (d: string) => { const w = dow(d); return w !== 0 && (w !== 6 || s.work_saturdays === 1) && !isHoliday(d) && !closed.has(d); };
  };
  const loadTasks = (siteId: number) => {
    const rows = db.prepare('SELECT * FROM tasks WHERE site_id = ? ORDER BY id').all(siteId) as Row[];
    const deps = db.prepare('SELECT d.task_id, d.needs_task_id, d.lag FROM task_deps d JOIN tasks t ON t.id = d.task_id WHERE t.site_id = ?').all(siteId) as Row[];
    const tasks: Task[] = rows.map((r) => ({ id: String(r.id), days: r.days, needs: deps.filter((d) => d.task_id === r.id).map((d) => ({ id: String(d.needs_task_id), lag: d.lag })), ...(r.not_before ? { notBefore: r.not_before } : {}) }));
    return { rows, tasks };
  };
  const plan = (s: Row, tasks: Task[]): Plan => {
    try { return schedule(tasks, { start: s.start_date, isWorkday: workdayFn(s), ...(s.deadline ? { deadline: s.deadline } : {}) }); }
    catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; }
  };
  const validDate = (d: string) => { const t = Date.parse(`${d}T00:00:00Z`); if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== d) throw new AppError('invalid', `日付が正しくありません: ${d}`); };

  const addSite = (a: Actor, i: { name: string; startDate: string; workSaturdays?: boolean; deadline?: string }) => write(a, () => {
    managerOnly(a); validDate(i.startDate); if (i.deadline) validDate(i.deadline);
    try { return { id: Number(db.prepare('INSERT INTO sites (name, start_date, work_saturdays, deadline) VALUES (?, ?, ?, ?)').run(i.name, i.startDate, i.workSaturdays ? 1 : 0, i.deadline ?? null).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の現場があります'); throw e; }
  });
  /** 工程の追加。先行作業は同じ現場の工程だけ。追加後の工程表が組めない(循環など)なら 422 で取り消す。 */
  const addTask = (a: Actor, siteId: number, i: { name: string; trade: string; days: number; notBefore?: string; needs?: { taskId: number; lag?: number }[] }) => write(a, () => {
    managerOnly(a); const s = site(siteId);
    if (i.notBefore) validDate(i.notBefore);
    let id: number;
    try { id = Number(db.prepare('INSERT INTO tasks (site_id, name, trade, days, not_before) VALUES (?, ?, ?, ?, ?)').run(siteId, i.name, i.trade, i.days, i.notBefore ?? null).lastInsertRowid); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の工程があります'); throw e; }
    for (const n of i.needs ?? []) {
      const p = db.prepare('SELECT site_id FROM tasks WHERE id = ?').get(n.taskId) as Row | undefined;
      if (!p || p.site_id !== siteId) throw new AppError('invalid', `先行の工程が見つかりません: ${n.taskId}`);
      db.prepare('INSERT OR REPLACE INTO task_deps (task_id, needs_task_id, lag) VALUES (?, ?, ?)').run(id, n.taskId, n.lag ?? 0);
    }
    plan(s, loadTasks(siteId).tasks); // 組めなければ例外 → トランザクションごと取り消し
    return { id };
  });
  const updateTask = (a: Actor, taskId: number, i: { days?: number; notBefore?: string }) => write(a, () => {
    managerOnly(a);
    const t = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as Row | undefined;
    if (!t) throw new AppError('not_found', '工程が見つかりません');
    if (i.notBefore) validDate(i.notBefore);
    db.prepare('UPDATE tasks SET days = ?, not_before = ? WHERE id = ?').run(i.days ?? t.days, i.notBefore ?? t.not_before, taskId);
    return { id: taskId };
  });
  /** 休工日(雨天・安全点検)の登録。現場の監督も登録できる。同じ日は理由を上書き。 */
  const addClosure = (a: Actor, siteId: number, i: { date: string; reason: string }) => write(a, () => {
    site(siteId); validDate(i.date);
    db.prepare('INSERT INTO closures (site_id, date, reason) VALUES (?, ?, ?) ON CONFLICT (site_id, date) DO UPDATE SET reason = excluded.reason').run(siteId, i.date, i.reason);
    return { date: i.date };
  });

  /** 同じ職種(班)の工程の日付範囲が重なっていれば、衝突として返す。 */
  const crewConflicts = (rows: Row[], p: Plan) => {
    const by = new Map(p.tasks.map((t) => [t.id, t]));
    const out: { trade: string; a: string; b: string }[] = [];
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      if (rows[i]!.trade !== rows[j]!.trade || rows[i]!.days === 0 || rows[j]!.days === 0) continue;
      const x = by.get(String(rows[i]!.id))!; const y = by.get(String(rows[j]!.id))!;
      if (x.start <= y.end && y.start <= x.end) out.push({ trade: rows[i]!.trade, a: rows[i]!.name, b: rows[j]!.name });
    }
    return out;
  };
  const view = (siteId: number) => {
    const s = site(siteId); const { rows, tasks } = loadTasks(siteId);
    if (rows.length === 0) return { site: { id: s.id, name: s.name }, tasks: [], end: null, lateBy: null, criticalPath: [], crewConflicts: [] };
    const p = plan(s, tasks);
    const cal = calendar(s.start_date, workdayFn(s));
    const base = new Map((db.prepare('SELECT task_id, end FROM baselines WHERE site_id = ?').all(siteId) as Row[]).map((r) => [r.task_id, r.end as string]));
    const name = new Map(rows.map((r) => [String(r.id), r]));
    return {
      site: { id: s.id, name: s.name, deadline: s.deadline }, end: p.end, lateBy: p.lateBy ?? null, criticalPath: p.criticalPath.map((id) => name.get(id)!.name),
      tasks: p.tasks.map((t) => ({ name: name.get(t.id)!.name, trade: name.get(t.id)!.trade, ...t, id: Number(t.id), slipWorkdays: base.has(Number(t.id)) ? cal.indexOnOrBefore(t.end) - cal.indexOnOrBefore(base.get(Number(t.id))!) : null })),
      crewConflicts: crewConflicts(rows, p),
    };
  };
  const saveBaseline = (a: Actor, siteId: number) => write(a, () => {
    managerOnly(a); const v = view(siteId);
    db.prepare('DELETE FROM baselines WHERE site_id = ?').run(siteId);
    for (const t of v.tasks) db.prepare('INSERT INTO baselines (site_id, task_id, start, end) VALUES (?, ?, ?, ?)').run(siteId, t.id, t.start, t.end);
    return { tasks: v.tasks.length, savedOn: toJstDate(now()) };
  });
  const impact = (siteId: number, taskId: number, extraDays: number) => {
    const s = site(siteId); const { rows, tasks } = loadTasks(siteId);
    const t = rows.find((r) => r.id === taskId);
    if (!t) throw new AppError('not_found', '工程が見つかりません');
    const name = new Map(rows.map((r) => [String(r.id), r.name as string]));
    const r = delayImpact(tasks, { start: s.start_date, isWorkday: workdayFn(s), ...(s.deadline ? { deadline: s.deadline } : {}) }, String(taskId), extraDays);
    return { task: t.name, extraDays, endBefore: r.endBefore, endAfter: r.endAfter, slipWorkdays: r.slipWorkdays, newlyCritical: r.newlyCritical.map((id) => name.get(id)), moved: r.moved.map((id) => name.get(id)) };
  };
  const csv = (siteId: number) => stringifyCsv([['工程', '職種', '開始', '終了', '日数', '余裕(稼働日)', 'クリティカル'], ...view(siteId).tasks.map((t) => [t.name, t.trade, t.start, t.end, t.days, t.float, t.critical ? '○' : ''])], { bom: true, guardFormulas: true });
  void addDays;
  return { addSite, addTask, updateTask, addClosure, view, saveBaseline, impact, csv };
}
