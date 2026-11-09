import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { isHoliday, toJstDate } from './lib/jpHolidays';
import { isValidPhone, parsePhone } from './lib/jpPhone';
import { contactPlan, nextRecall, recallStatus, type RecallState } from './lib/recallSchedule';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'staff' };
type Row = Record<string, any>;
const ORDER: Record<RecallState, number> = { overdue: 0, due: 1, remind: 2, not_yet: 3, lapsed: 4 };
const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const patient = (id: number) => { const r = db.prepare('SELECT * FROM patients WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '患者が見つかりません'); return r; };
  /** 診療日の判定: 休診の曜日と(設定により)祝日を除く */
  const isOpenFn = () => {
    const s = db.prepare('SELECT * FROM settings WHERE id = 1').get() as Row;
    const closed = new Set(String(s.closed_weekdays).split(',').filter(Boolean).map(Number));
    return (d: string) => !closed.has(dow(d)) && !(s.closed_on_holidays === 1 && isHoliday(d));
  };
  const dueOf = (p: Row, lastVisit: string) => nextRecall(lastVisit, p.interval_months, isOpenFn());

  const setClosedWeekdays = (a: Actor, weekdays: number[], closedOnHolidays = true) => write(a, () => {
    adminOnly(a);
    if (new Set(weekdays).size >= 7) throw new AppError('invalid', '毎日が休診になります');
    db.prepare('UPDATE settings SET closed_weekdays = ?, closed_on_holidays = ? WHERE id = 1').run([...new Set(weekdays)].sort().join(','), closedOnHolidays ? 1 : 0);
    return { weekdays };
  });
  const addPatient = (a: Actor, i: { name: string; phone: string; intervalMonths?: number }) => write(a, () => {
    const ph = isValidPhone(i.phone) ? parsePhone(i.phone) : null;
    if (!ph) throw new AppError('invalid', '電話番号が正しくありません');
    try { return { id: Number(db.prepare('INSERT INTO patients (name, phone, interval_months, created_at) VALUES (?, ?, ?, ?)').run(i.name, ph.digits, i.intervalMonths ?? 6, now().toISOString()).lastInsertRowid), phone: ph.formatted ?? ph.digits }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前・電話番号の患者がいます'); throw e; }
  });
  const updatePatient = (a: Actor, id: number, i: { optOut?: boolean; intervalMonths?: number }) => write(a, () => {
    const p = patient(id);
    db.prepare('UPDATE patients SET opt_out = ?, interval_months = ? WHERE id = ?').run(i.optOut === undefined ? p.opt_out : i.optOut ? 1 : 0, i.intervalMonths ?? p.interval_months, id);
    return { id };
  });
  /** 来院の記録。次回のリコールの目安日(休診日を避ける)を返す。同じ日の二重登録は 409 */
  const recordVisit = (a: Actor, patientId: number, i: { date: string; kind: string }) => write(a, () => {
    const p = patient(patientId);
    if (i.date > today()) throw new AppError('invalid', '日付が未来です');
    try { db.prepare('INSERT INTO visits (patient_id, date, kind) VALUES (?, ?, ?)').run(patientId, i.date, i.kind); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', 'この日の来院はすでに記録されています'); throw e; }
    const last = (db.prepare('SELECT MAX(date) AS d FROM visits WHERE patient_id = ?').get(patientId) as Row).d as string;
    return { nextRecall: dueOf(p, last) };
  });
  const logContact = (a: Actor, patientId: number, i: { date: string; channel: string }) => write(a, () => {
    const p = patient(patientId);
    if (p.opt_out) throw new AppError('conflict', '連絡を望まない患者です');
    if (i.date > today()) throw new AppError('invalid', '日付が未来です');
    db.prepare('INSERT INTO contacts (patient_id, sent_on, channel, created_by) VALUES (?, ?, ?, ?)').run(patientId, i.date, i.channel, a.userId);
    return { ok: true };
  });

  /** リコール対象の一覧: 案内の時期・猶予内・過ぎた患者を、過ぎた順に。連絡してよい日と、連絡できない理由を付ける */
  const recalls = (asOf?: string, states: RecallState[] = ['overdue', 'due', 'remind']) => {
    const t = asOf ?? today();
    const rows = db.prepare('SELECT p.*, (SELECT MAX(date) FROM visits WHERE patient_id = p.id) AS last_visit FROM patients p ORDER BY p.id').all() as Row[];
    const out = rows.filter((p) => p.last_visit).map((p) => {
      const due = dueOf(p, p.last_visit);
      const st = recallStatus(due, t);
      const contacts = (db.prepare('SELECT sent_on FROM contacts WHERE patient_id = ? ORDER BY sent_on').all(p.id) as Row[]).map((c) => c.sent_on as string);
      const plan = contactPlan(due, t, contacts, { optOut: !!p.opt_out, lastVisit: p.last_visit });
      return { patientId: p.id, name: p.name, phone: p.phone, lastVisit: p.last_visit, intervalMonths: p.interval_months, dueDate: due, state: st.state, daysUntil: st.daysUntil, attempts: plan.attempts, contactable: plan.contactable, contactOn: plan.on, ...(plan.reason ? { reason: plan.reason } : {}) };
    }).filter((x) => states.includes(x.state));
    return out.sort((x, y) => ORDER[x.state] - ORDER[y.state] || x.dueDate.localeCompare(y.dueDate) || x.patientId - y.patientId);
  };
  /** きょう連絡する人の一覧(CSV)。電話番号は整形して出す */
  const callListCsv = (asOf?: string) => {
    const t = asOf ?? today();
    return stringifyCsv([['氏名', '電話番号', '前回来院', '目安日', '状態', '連絡回数'], ...recalls(t).filter((r) => r.contactable && r.contactOn === t).map((r) => [r.name, parsePhone(r.phone)?.formatted ?? r.phone, r.lastVisit, r.dueDate, r.state, r.attempts])], { bom: true, guardFormulas: true });
  };
  return { setClosedWeekdays, addPatient, updatePatient, recordVisit, logContact, recalls, callListCsv };
}
