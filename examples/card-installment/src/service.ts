import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { addMonths, addDays, isBusinessDay, toJstDate } from './lib/jpHolidays';
import { apr, buildSchedule, revolvingSchedule, type Row as SchedRow } from './lib/amortization';
import { accruedFee, applyPayment, type Debt } from './lib/arrears';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const ym = (d: string) => d.slice(0, 7);

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const setting = (k: string) => Number((db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as Row).value);
  const customer = (id: number) => { const r = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', 'お客様が見つかりません'); return r; };

  /** 支払日: 翌月の pay_day、休日なら次の営業日 */
  const dueOf = (payMonth: string) => { let d = `${payMonth}-${String(setting('pay_day')).padStart(2, '0')}`; while (!isBusinessDay(d)) d = addDays(d, 1); return d; };
  /** 締め日(既定 15 日)までの購入は翌月、過ぎた購入は翌々月の支払日から */
  const firstPayMonth = (purchasedOn: string) => addMonths(`${ym(purchasedOn)}-01`, purchasedOn.slice(8) <= String(setting('closing_day')).padStart(2, '0') ? 1 : 2).slice(0, 7);

  const addCustomer = (a: Actor, name: string) => write(a, () => ({ id: Number(db.prepare('INSERT INTO customers (name) VALUES (?)').run(name).lastInsertRowid) }));
  /** 契約(分割 or リボ)。返済予定表を保存し、お客様に表示する実質年率を計算する。 */
  const contract = (a: Actor, i: { customerId: number; amount: number; purchasedOn?: string; months?: number; monthlyPayment?: number }) => write(a, () => {
    customer(i.customerId);
    const purchasedOn = i.purchasedOn ?? today();
    if (purchasedOn > today()) throw new AppError('invalid', '購入日が未来です');
    let rows: SchedRow[]; let rate: number; let kind: 'installment' | 'revolving'; let months: number;
    if (i.monthlyPayment !== undefined) {
      kind = 'revolving'; rate = setting('revolving_rate');
      try { rows = revolvingSchedule({ balance: i.amount, annualRate: rate, payment: i.monthlyPayment, maxMonths: 120 }); } catch (e) { throw new AppError('invalid', `この支払額では返済できません: ${(e as Error).message}`); }
      months = rows.length;
    } else {
      const plan = db.prepare('SELECT * FROM plans WHERE months = ?').get(i.months ?? 0) as Row | undefined;
      if (!plan) throw new AppError('invalid', '取り扱いのない回数です');
      kind = 'installment'; rate = plan.annual_rate; months = plan.months;
      rows = buildSchedule({ principal: i.amount, annualRate: rate, months });
    }
    const first = firstPayMonth(purchasedOn);
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'CT', period: 'month', width: 5 }, now());
    const aprValue = apr(i.amount, rows.map((r) => r.payment));
    db.prepare('INSERT INTO contracts (id, number, customer_id, kind, amount, months, annual_rate, apr, purchased_on, first_pay_month, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, number, i.customerId, kind, i.amount, months, rate, aprValue, purchasedOn, first, now().toISOString());
    for (const r of rows) db.prepare('INSERT INTO installments (contract_id, no, pay_month, payment, principal, interest, balance) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, r.no, addMonths(`${first}-01`, r.no - 1).slice(0, 7), r.payment, r.principal, r.interest, r.balance);
    return { id, number, kind, months, firstPayMonth: first, firstDueOn: dueOf(first), apr: Math.round(aprValue * 10000) / 10000, totalPayment: rows.reduce((s, r) => s + r.payment, 0), schedule: rows };
  });
  const getContract = (id: string) => {
    const c = db.prepare('SELECT * FROM contracts WHERE id = ?').get(id) as Row | undefined;
    if (!c) throw new AppError('not_found', '契約が見つかりません');
    return { id, number: c.number, kind: c.kind, amount: c.amount, months: c.months, annualRate: c.annual_rate, apr: c.apr, firstPayMonth: c.first_pay_month, installments: db.prepare('SELECT no, pay_month AS payMonth, payment, principal, interest, balance FROM installments WHERE contract_id = ? ORDER BY no').all(id) };
  };

  /** 月次の請求。同じ月は何度流しても二重にならない。お客様ごとに、その月に請求する回を合計する。 */
  const bill = (a: Actor, payMonth: string) => write(a, () => {
    let created = 0;
    const rows = db.prepare('SELECT c.customer_id AS customer_id, SUM(i.payment) AS total FROM installments i JOIN contracts c ON c.id = i.contract_id WHERE i.pay_month = ? GROUP BY c.customer_id ORDER BY c.customer_id').all(payMonth) as Row[];
    for (const r of rows) {
      const res = db.prepare('INSERT OR IGNORE INTO statements (id, customer_id, pay_month, due_on, total, principal) VALUES (?, ?, ?, ?, ?, ?)').run(randomUUID(), r.customer_id, payMonth, dueOf(payMonth), r.total, r.total);
      created += Number(res.changes);
    }
    return { payMonth, dueOn: dueOf(payMonth), created };
  });
  const policy = () => ({ annualRate: setting('late_rate'), basis: 365 as const });
  const toDebt = (s: Row): Debt => ({ id: s.id, dueOn: s.due_on, principal: s.principal, unpaidFee: s.unpaid_fee, ...(s.fee_from ? { feeFrom: s.fee_from } : {}) });
  const statement = (id: string, asOf = today()) => {
    const s = db.prepare('SELECT * FROM statements WHERE id = ?').get(id) as Row | undefined;
    if (!s) throw new AppError('not_found', '請求が見つかりません');
    const fee = accruedFee(toDebt(s), asOf, policy());
    return { id, customerId: s.customer_id, payMonth: s.pay_month, dueOn: s.due_on, total: s.total, principal: s.principal, lateFee: fee, due: s.principal + fee, overdue: asOf > s.due_on && s.principal + fee > 0 };
  };
  /** 入金。遅れていれば遅延損害金 → 元本の順(部分入金は持ち越す)。明細番号が同じものは二重に取り込まない。 */
  const pay = (a: Actor, id: string, i: { amount: number; paidOn: string; reference: string }) => write(a, () => {
    const s = db.prepare('SELECT * FROM statements WHERE id = ?').get(id) as Row | undefined;
    if (!s) throw new AppError('not_found', '請求が見つかりません');
    if (i.paidOn > today()) throw new AppError('invalid', '入金日が未来です');
    if (db.prepare('SELECT 1 FROM statement_payments WHERE reference = ?').get(i.reference)) throw new AppError('conflict', 'この入金はすでに取り込み済みです');
    const res = applyPayment([toDebt(s)], { amount: i.amount, paidOn: i.paidOn }, policy());
    const st = res.settlements[0]!;
    db.prepare('UPDATE statements SET principal = ?, unpaid_fee = ?, fee_from = ? WHERE id = ?').run(st.after.principal, st.after.unpaidFee, i.paidOn, id);
    db.prepare('INSERT INTO statement_payments (id, statement_id, reference, amount, paid_on, paid_fee, paid_principal, overpaid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(randomUUID(), id, i.reference, i.amount, i.paidOn, st.paidFee, st.paidPrincipal, res.overpaid);
    return { paidFee: st.paidFee, paidPrincipal: st.paidPrincipal, overpaid: res.overpaid, remaining: st.after.principal + st.after.unpaidFee };
  });
  const scheduleCsv = (id: string) => stringifyCsv([['回', '請求月', '支払額', '元本', '手数料', '残高'], ...(getContract(id).installments as Row[]).map((r) => [r.no, r.payMonth, r.payment, r.principal, r.interest, r.balance])], { bom: true });
  const statementsOf = (customerId: number) => (db.prepare('SELECT id FROM statements WHERE customer_id = ? ORDER BY pay_month').all(customerId) as Row[]).map((r) => statement(r.id));
  return { addCustomer, contract, getContract, bill, statement, pay, scheduleCsv, statementsOf };
}
