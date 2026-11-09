import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { addDays, addMonths, isBusinessDay, toJstDate } from './lib/jpHolidays';
import { accruedFee, applyPayment, type Debt } from './lib/arrears';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;

/** 引落日。毎月 27 日、土日祝なら次の営業日。 */
export function dueDateOf(month: string): string {
  let d = `${month}-27`;
  while (!isBusinessDay(d)) d = addDays(d, 1);
  return d;
}

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const setting = (k: string) => Number((db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as Row).value);
  const policy = () => ({ annualRate: setting('late_rate'), graceDays: setting('grace_days'), basis: 365 as const });
  const unit = (id: number) => { const r = db.prepare('SELECT * FROM units WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '住戸が見つかりません'); return r; };
  const toDebt = (r: Row): Debt => ({ id: r.id, dueOn: r.due_on, principal: r.principal, costs: r.costs, unpaidFee: r.unpaid_fee, ...(r.fee_from ? { feeFrom: r.fee_from } : {}) });
  const open = (unitId: number) => (db.prepare('SELECT * FROM debts WHERE unit_id = ? AND (principal > 0 OR costs > 0 OR unpaid_fee > 0) ORDER BY due_on, id').all(unitId) as Row[]);

  const addUnit = (a: Actor, i: { room: string; owner: string; mgmtFee: number; reserveFee: number }) => write(a, () => {
    try {
      const r = db.prepare('INSERT INTO units (room, owner, mgmt_fee, reserve_fee) VALUES (?, ?, ?, ?)').run(i.room, i.owner, i.mgmtFee, i.reserveFee);
      return { id: Number(r.lastInsertRowid) };
    } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ部屋番号があります'); throw e; }
  });

  /** 月次の請求。同じ月を何度実行しても二重にならない。払いすぎ(前払い)があれば請求日に充当する。 */
  const bill = (a: Actor, month: string) => write(a, () => {
    if (month > addMonths(`${today().slice(0, 7)}-01`, 1).slice(0, 7)) throw new AppError('invalid', '2 か月以上先の請求は作れません');
    const dueOn = dueDateOf(month);
    let created = 0;
    for (const u of db.prepare('SELECT * FROM units WHERE active = 1 ORDER BY id').all() as Row[]) {
      const total = u.mgmt_fee + u.reserve_fee;
      if (total === 0) continue;
      const id = randomUUID();
      const r = db.prepare('INSERT OR IGNORE INTO debts (id, unit_id, month, due_on, principal_total, principal) VALUES (?, ?, ?, ?, ?, ?)').run(id, u.id, month, dueOn, total, total);
      if (r.changes === 0) continue;
      created++;
      const credit = (db.prepare('SELECT amount FROM credits WHERE unit_id = ?').get(u.id) as Row | undefined)?.amount ?? 0;
      if (credit > 0) {
        const use = Math.min(credit, total);
        db.prepare('UPDATE debts SET principal = principal - ? WHERE id = ?').run(use, id);
        db.prepare('UPDATE credits SET amount = amount - ? WHERE unit_id = ?').run(use, u.id);
      }
    }
    return { month, dueOn, created };
  });

  /** 入金。reference(振込明細の番号など)が同じものは二重に取り込まない。 */
  const pay = (a: Actor, i: { unitId: number; amount: number; paidOn: string; reference: string }) => write(a, () => {
    unit(i.unitId);
    if (i.paidOn > today()) throw new AppError('invalid', '入金日が未来です');
    if (db.prepare('SELECT 1 FROM payments WHERE reference = ?').get(i.reference)) throw new AppError('conflict', 'この入金はすでに取り込み済みです');
    const rows = open(i.unitId);
    const res = applyPayment(rows.map(toDebt), { amount: i.amount, paidOn: i.paidOn }, policy());
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'RC', period: 'month', width: 5 }, now());
    db.prepare('INSERT INTO payments (id, number, unit_id, reference, amount, paid_on, applied, overpaid, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, number, i.unitId, i.reference, i.amount, i.paidOn, res.applied, res.overpaid, now().toISOString());
    for (const s of res.settlements) {
      db.prepare('UPDATE debts SET principal = ?, costs = ?, unpaid_fee = ?, fee_from = ? WHERE id = ?').run(s.after.principal, s.after.costs, s.after.unpaidFee, i.paidOn, s.id);
      db.prepare('INSERT INTO payment_lines (payment_id, debt_id, paid_costs, paid_fee, paid_principal) VALUES (?, ?, ?, ?, ?)').run(id, s.id, s.paidCosts, s.paidFee, s.paidPrincipal);
    }
    if (res.overpaid > 0) db.prepare('INSERT INTO credits (unit_id, amount) VALUES (?, ?) ON CONFLICT (unit_id) DO UPDATE SET amount = amount + excluded.amount').run(i.unitId, res.overpaid);
    return { id, number, applied: res.applied, overpaid: res.overpaid, lines: res.settlements.filter((s) => s.paidCosts + s.paidFee + s.paidPrincipal > 0).map((s) => ({ debtId: s.id, paidCosts: s.paidCosts, paidFee: s.paidFee, paidPrincipal: s.paidPrincipal })) };
  });

  /** 督促。期限から 30 日を過ぎた請求に、督促の費用を 1 回だけ載せる。 */
  const dun = (a: Actor) => write(a, () => {
    const cost = setting('dunning_cost');
    const cutoff = addDays(today(), -30);
    const r = db.prepare('UPDATE debts SET costs = costs + ?, dunned_on = ? WHERE principal > 0 AND due_on <= ? AND dunned_on IS NULL').run(cost, today(), cutoff);
    return { dunned: Number(r.changes), cost };
  });

  /** 現在の残高。損害金は保存せず、基準日までの分をその場で計算する。 */
  const statement = (unitId: number, asOf = today()) => {
    const u = unit(unitId);
    const p = policy();
    const lines = open(unitId).map((r) => {
      const fee = accruedFee(toDebt(r), asOf, p);
      return { debtId: r.id, month: r.month, dueOn: r.due_on, principal: r.principal, costs: r.costs, fee, total: r.principal + r.costs + fee, overdueDays: asOf > r.due_on ? Math.round((Date.parse(asOf) - Date.parse(r.due_on)) / 86_400_000) : 0 };
    });
    const credit = (db.prepare('SELECT amount FROM credits WHERE unit_id = ?').get(unitId) as Row | undefined)?.amount ?? 0;
    return { unit: { id: u.id, room: u.room, owner: u.owner }, asOf, lines, total: lines.reduce((s, l) => s + l.total, 0), credit };
  };
  const statementCsv = (unitId: number, asOf?: string) => {
    const s = statement(unitId, asOf);
    return stringifyCsv([['月', '期限', '元本', '費用', '損害金', '合計'], ...s.lines.map((l) => [l.month, l.dueOn, l.principal, l.costs, l.fee, l.total])], { bom: true, guardFormulas: true });
  };
  return { addUnit, bill, pay, dun, statement, statementCsv };
}
