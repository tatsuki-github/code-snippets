import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { canAssign, checkRoster, type Duty, type Rules, type Violation } from './lib/dutyRoster';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const DAY = 86_400_000;
const NEAR = 45 * DAY; // 規則の窓(最長 28 日)より広く、前後の勤務を読む
const JST = 9 * 3_600_000;
const jstMonthRange = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return { from: new Date(Date.UTC(y, m - 1, 1) - JST).toISOString(), to: new Date(Date.UTC(y, m, 1) - JST).toISOString() };
};

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const rules = (): Rules => JSON.parse((db.prepare('SELECT rules FROM roster_rules WHERE id = 1').get() as Row).rules);
  const crew = (id: number) => { const r = db.prepare('SELECT * FROM crew WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '乗員が見つかりません'); return r; };
  const dutiesOf = (crewId: number, fromMs: number, toMs: number): (Duty & { overridden: boolean })[] =>
    (db.prepare('SELECT * FROM duties WHERE crew_id = ? AND end_at > ? AND start_at < ? ORDER BY start_at, id').all(crewId, new Date(fromMs).toISOString(), new Date(toMs).toISOString()) as Row[])
      .map((r) => ({ id: r.id, start: r.start_at, end: r.end_at, minutes: r.minutes, overridden: r.override_reason !== null }));
  const strip = (d: Duty & { overridden?: boolean }): Duty => ({ id: d.id, start: d.start, end: d.end, ...(d.minutes !== undefined ? { minutes: d.minutes } : {}) });

  const addCrew = (a: Actor, i: { name: string; role: 'captain' | 'first_officer' | 'cabin' }) => write(a, () => ({ id: Number(db.prepare('INSERT INTO crew (name, role) VALUES (?, ?)').run(i.name, i.role).lastInsertRowid) }));
  const setRules = (a: Actor, r: Rules) => write(a, () => {
    if (a.role !== 'admin') throw new AppError('forbidden', '規則の変更は管理者だけができます');
    try { checkRoster([], r); } catch (e) { throw new AppError('invalid', (e as Error).message); }
    db.prepare('UPDATE roster_rules SET rules = ? WHERE id = 1').run(JSON.stringify(r));
    return r;
  });
  const getRules = rules;

  /**
   * 勤務の割り当て。規則に違反するなら 409 で理由を返す。管理者は override(理由つき)で例外を認められる。
   * 足す前から違反していたものは責めない(新しく出る違反だけを見る)。
   */
  const assign = (a: Actor, crewId: number, i: { start: string; end: string; minutes?: number; label?: string; override?: string }) => write(a, () => {
    crew(crewId);
    const s = Date.parse(i.start); const e = Date.parse(i.end);
    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) throw new AppError('invalid', '開始と終了の時刻が不正です');
    const id = randomUUID();
    const cand: Duty = { id, start: new Date(s).toISOString(), end: new Date(e).toISOString(), minutes: i.minutes ?? Math.round((e - s) / 60_000) };
    const check = canAssign(dutiesOf(crewId, s - NEAR, e + NEAR).map(strip), cand, rules());
    if (!check.ok) {
      if (i.override === undefined) throw new AppError('conflict', '勤務割の規則に違反します', { violations: check.violations });
      if (a.role !== 'admin') throw new AppError('forbidden', '規則の例外は管理者だけが認められます', { violations: check.violations });
    }
    db.prepare('INSERT INTO duties (id, crew_id, start_at, end_at, minutes, label, override_reason, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, crewId, cand.start, cand.end, cand.minutes!, i.label ?? null, check.ok ? null : i.override!, a.userId, now().toISOString());
    return { id, overridden: !check.ok, violations: check.violations };
  });
  const remove = (a: Actor, dutyId: string) => write(a, () => {
    if (db.prepare('DELETE FROM duties WHERE id = ?').run(dutyId).changes === 0) throw new AppError('not_found', '勤務が見つかりません');
    return { id: dutyId };
  });
  /** 乗員 1 人の月(日本時間)の勤務と、規則違反。前後 45 日の勤務を含めて判定し、その月の勤務に出た違反を返す。 */
  const month = (crewId: number, ym: string) => {
    const c = crew(crewId);
    const { from, to } = jstMonthRange(ym);
    const all = dutiesOf(crewId, Date.parse(from) - NEAR, Date.parse(to) + NEAR);
    const inMonth = all.filter((d) => d.end > from && d.start < to);
    const ids = new Set(inMonth.map((d) => d.id));
    const violations = checkRoster(all.map(strip), rules()).filter((v) => ids.has(v.dutyId));
    const flightMin = inMonth.reduce((s, d) => s + (d.minutes ?? 0), 0);
    return { crew: { id: c.id, name: c.name, role: c.role }, month: ym, duties: inMonth, flightMinutes: flightMin, violations };
  };
  /** 全乗員の月次の一覧(乗務時間と違反の数)。 */
  const summary = (ym: string) => (db.prepare('SELECT * FROM crew WHERE active = 1 ORDER BY id').all() as Row[]).map((c) => {
    const m = month(c.id, ym);
    return { crewId: c.id, name: c.name, role: c.role, duties: m.duties.length, flightMinutes: m.flightMinutes, violations: m.violations.length };
  });
  const summaryCsv = (ym: string) => stringifyCsv([['乗員', '職種', '勤務数', '乗務時間(分)', '違反'], ...summary(ym).map((x) => [x.name, x.role, x.duties, x.flightMinutes, x.violations])], { bom: true, guardFormulas: true });
  return { addCrew, setRules, getRules, assign, remove, month, summary, summaryCsv, violationsText: (v: Violation[]) => v.map((x) => x.message) };
}
