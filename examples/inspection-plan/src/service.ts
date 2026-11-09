import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { isBusinessDay, toJstDate } from './lib/jpHolidays';
import { dueAfterInspection, dueStatus, planWork, type Grade } from './lib/inspectionCycle';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'inspector' };
type Row = Record<string, any>;
const SEVERITY: Record<string, number> = { S: 3, C: 2, B: 1, A: 0 };
/** 期限の 30 日前から点検してよい(それより早いと臨時の点検として、実施日から周期を数え直す) */
export const EARLY_DAYS = 30;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const asset = (id: number) => { const r = db.prepare('SELECT * FROM assets WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '点検対象が見つかりません'); return r; };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };

  const addAsset = (a: Actor, i: { name: string; kind: string; intervalMonths: number; nextDue: string }) => write(a, () => {
    adminOnly(a); range(() => dueStatus(i.nextDue, today()));
    try { return { id: Number(db.prepare('INSERT INTO assets (name, kind, interval_months, next_due) VALUES (?, ?, ?, ?)').run(i.name, i.kind, i.intervalMonths, i.nextDue).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の点検対象があります'); throw e; }
  });
  const updateAsset = (a: Actor, id: number, i: { intervalMonths?: number; retired?: boolean }) => write(a, () => {
    adminOnly(a); const r = asset(id);
    db.prepare('UPDATE assets SET interval_months = ?, status = ?, planned_on = ? WHERE id = ?').run(i.intervalMonths ?? r.interval_months, i.retired === undefined ? r.status : i.retired ? 'retired' : 'active', i.retired ? null : r.planned_on, id);
    return { id };
  });

  /** 点検の記録。判定(A/B/C/S)と実施日から次回の期限を更新する。未来の日・前回より前の日は不可、同じ日の二重登録は 409 */
  const inspect = (a: Actor, id: number, i: { doneOn: string; grade: Grade; notes?: string }) => write(a, () => {
    const r = asset(id);
    if (r.status !== 'active') throw new AppError('conflict', '廃止した点検対象です');
    if (i.doneOn > today()) throw new AppError('invalid', '実施日が未来です');
    if (r.last_done && i.doneOn < r.last_done) throw new AppError('invalid', `前回(${r.last_done})より前の日です`);
    const d = range(() => dueAfterInspection(r.next_due, i.doneOn, r.interval_months, i.grade, { earlyDays: EARLY_DAYS }));
    try { db.prepare('INSERT INTO inspections (asset_id, done_on, grade, notes, inspector_id, due_before, due_after, kind, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, i.doneOn, i.grade, i.notes ?? null, a.userId, r.next_due, d.due, d.kind, d.reason); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', 'この日の点検はすでに記録されています'); throw e; }
    db.prepare('UPDATE assets SET next_due = ?, last_done = ?, last_grade = ?, planned_on = NULL WHERE id = ?').run(d.due, i.doneOn, i.grade, id);
    return { nextDue: d.due, kind: d.kind, reason: d.reason };
  });

  /** 期限の状況。超過・近い対象を、直近の判定が重い順(S > C > B > A)、期限が近い順に並べる */
  const dashboard = (asOf?: string) => {
    const t = asOf ?? today();
    const rows = (db.prepare("SELECT * FROM assets WHERE status = 'active'").all() as Row[]).map((r) => ({ id: r.id, name: r.name, kind: r.kind, nextDue: r.next_due, lastGrade: r.last_grade, plannedOn: r.planned_on, ...dueStatus(r.next_due, t) }));
    const counts = { ok: 0, soon: 0, overdue: 0 }; for (const r of rows) counts[r.state]++;
    const attention = rows.filter((r) => r.state !== 'ok').sort((x, y) => (x.state === 'overdue' ? 0 : 1) - (y.state === 'overdue' ? 0 : 1) || (SEVERITY[y.lastGrade ?? 'A'] ?? 0) - (SEVERITY[x.lastGrade ?? 'A'] ?? 0) || x.daysUntil - y.daysUntil || x.id - y.id);
    return { asOf: t, counts, attention };
  };

  /**
   * 作業計画(管理者): 期限が to までの点検対象を、1 日あたり capacityPerDay 件までで、期限の 30 日前以降の最も早い稼働日(土日祝を除く)へ割り当てる。
   * 期限までに入らない分と、すでに期限を過ぎている分は overflow として最初に空く日を示す。計画は assets.planned_on に保存する
   */
  const makePlan = (a: Actor, i: { from: string; to: string; capacityPerDay: number }) => write(a, () => {
    adminOnly(a);
    if (i.to < i.from) throw new AppError('invalid', '期間が逆です');
    const items = (db.prepare("SELECT id, name, next_due FROM assets WHERE status = 'active' AND next_due <= ? ORDER BY next_due, id").all(i.to) as Row[]);
    const planned = range(() => planWork(items.map((r) => ({ id: String(r.id), due: r.next_due as string })), { from: i.from, capacityPerDay: i.capacityPerDay, isWorkday: (d) => isBusinessDay(d), earlyDays: EARLY_DAYS }));
    const out = planned.map((p, k) => {
      const date = p.planned ?? p.plannedLate ?? null;
      db.prepare('UPDATE assets SET planned_on = ? WHERE id = ?').run(date, Number(p.id));
      return { assetId: Number(p.id), name: items[k]!.name, due: p.due, plannedOn: date, overflow: p.overflow };
    });
    return { from: i.from, to: i.to, items: out, overflow: out.filter((x) => x.overflow).length };
  });
  const plan = (from: string, to: string) => db.prepare("SELECT id AS assetId, name, kind, next_due AS due, planned_on AS plannedOn FROM assets WHERE status = 'active' AND planned_on >= ? AND planned_on <= ? ORDER BY planned_on, id").all(from, to);
  const planCsv = (from: string, to: string) => stringifyCsv([['実施予定日', '点検対象', '種別', '期限'], ...(plan(from, to) as Row[]).map((r) => [r.plannedOn, r.name, r.kind, r.due])], { bom: true, guardFormulas: true });
  const history = (id: number) => { asset(id); return db.prepare('SELECT done_on AS doneOn, grade, notes, due_before AS dueBefore, due_after AS dueAfter, kind, reason FROM inspections WHERE asset_id = ? ORDER BY done_on').all(id); };
  return { addAsset, updateAsset, inspect, dashboard, makePlan, plan, planCsv, history };
}
