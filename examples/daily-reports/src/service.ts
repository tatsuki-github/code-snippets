import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { addBusinessDays, addDays, isBusinessDay, toJstDate } from './lib/jpHolidays';
import { alignedPrior, growth, missingDays, rollup, type Daily, type Mode } from './lib/periodCompare';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
export type Metric = 'sales' | 'visits';
const lastDayOf = (ym: string) => { const [y, m] = ym.split('-').map(Number) as [number, number]; return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`; };
const datesOf = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const branch = (id: number) => { const r = db.prepare('SELECT * FROM branches WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '拠点が見つかりません'); return r; };

  const addBranch = (a: Actor, i: { name: string; region: string }) => write(a, () => {
    try { return { id: Number(db.prepare('INSERT INTO branches (name, region) VALUES (?, ?)').run(i.name, i.region).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の拠点があります'); throw e; }
  });
  /** 日報の提出(同じ日は上書き)。未来の日付は 422。提出が営業日の翌営業日を過ぎていれば late を返す。 */
  const submit = (a: Actor, branchId: number, i: { date: string; sales: number; visits: number; note?: string }) => write(a, () => {
    const b = branch(branchId);
    if (!b.active) throw new AppError('conflict', '休止中の拠点です');
    if (i.date > today()) throw new AppError('invalid', '日付が未来です');
    const prev = db.prepare('SELECT submitted_on FROM reports WHERE branch_id = ? AND date = ?').get(branchId, i.date) as Row | undefined;
    db.prepare('INSERT INTO reports (branch_id, date, sales, visits, note, submitted_on, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (branch_id, date) DO UPDATE SET sales = excluded.sales, visits = excluded.visits, note = excluded.note, updated_at = excluded.updated_at')
      .run(branchId, i.date, i.sales, i.visits, i.note ?? null, today(), now().toISOString());
    const due = addBusinessDays(i.date, 1); // 提出期限 = 翌営業日(営業日でない日付の日報なら、その次の営業日)
    return { date: i.date, updated: prev !== undefined, late: (prev?.submitted_on ?? today()) > due };
  });

  const daily = (metric: Metric, from: string, to: string, branchId?: number): Daily[] =>
    (db.prepare(`SELECT date, SUM(${metric}) AS value FROM reports WHERE date >= ? AND date <= ? ${branchId ? 'AND branch_id = ?' : ''} GROUP BY date ORDER BY date`).all(...(branchId ? [from, to, branchId] : [from, to])) as Row[]).map((r) => ({ date: r.date, value: r.value }));
  const sumOn = (metric: Metric, dates: string[], branchId?: number) => { const set = new Set(dates); return daily(metric, dates[0]!, dates[dates.length - 1]!, branchId).filter((d) => set.has(d.date)).reduce((s, d) => s + d.value, 0); };

  /**
   * 月のダッシュボード。当月の合計を、各日の対応日(前年同曜日・前月同日 など)の合計と比べる。
   * 日報の提出率は、きょう(または月末)までの営業日のうち提出のあった拠点×日の割合。
   */
  const dashboard = (q: { month: string; compare: Mode; metric?: Metric }) => {
    const metric = q.metric ?? 'sales';
    const from = `${q.month}-01`; const to = lastDayOf(q.month);
    const upTo = today() < to ? today() : to;
    if (from > today()) throw new AppError('invalid', '先の月は集計できません');
    const dates = datesOf(from, upTo);
    const prior = dates.map((d) => alignedPrior(d, q.compare));
    const cur = sumOn(metric, dates); const prev = sumOn(metric, prior);
    const branches = (db.prepare('SELECT * FROM branches WHERE active = 1 ORDER BY id').all() as Row[]).map((b) => {
      const c = sumOn(metric, dates, b.id); const p = sumOn(metric, prior, b.id);
      const miss = missingDays((db.prepare('SELECT date FROM reports WHERE branch_id = ? AND date >= ? AND date <= ?').all(b.id, from, upTo) as Row[]).map((r) => r.date), from, upTo, isBusinessDay);
      return { branchId: b.id, name: b.name, region: b.region, current: c, previous: p, ...growth(c, p), missingDays: miss.length };
    });
    const required = dates.filter((d) => isBusinessDay(d)).length * branches.length;
    const missing = branches.reduce((s, b) => s + b.missingDays, 0);
    return { month: q.month, compare: q.compare, metric, through: upTo, current: cur, previous: prev, ...growth(cur, prev), submissionRate: required === 0 ? null : Math.round(((required - missing) / required) * 1000) / 10, branches };
  };
  const series = (q: { by: 'week' | 'month' | 'quarter'; from: string; to: string; metric?: Metric; branchId?: number }) => {
    if (q.to < q.from) throw new AppError('invalid', '期間の指定が逆です');
    if (q.branchId) branch(q.branchId);
    return rollup(daily(q.metric ?? 'sales', q.from, q.to, q.branchId), q.by);
  };
  /** 拠点の未提出の営業日と、提出が遅れた日(翌営業日を過ぎて初めて提出) */
  const missing = (branchId: number, from: string, to: string) => {
    branch(branchId);
    const rows = db.prepare('SELECT date, submitted_on FROM reports WHERE branch_id = ? AND date >= ? AND date <= ?').all(branchId, from, to) as Row[];
    return { missing: missingDays(rows.map((r) => r.date), from, to > today() ? today() : to, isBusinessDay), late: rows.filter((r) => r.submitted_on > addBusinessDays(r.date, 1)).map((r) => r.date) };
  };
  const dashboardCsv = (q: Parameters<typeof dashboard>[0]) => { const d = dashboard(q); return stringifyCsv([['拠点', '地域', '当月', '比較対象', '増減', '増減率(%)', '未提出日数'], ...d.branches.map((b) => [b.name, b.region, b.current, b.previous, b.diff, b.pct ?? '', b.missingDays])], { bom: true, guardFormulas: true }); };
  return { addBranch, submit, dashboard, series, missing, dashboardCsv };
}
