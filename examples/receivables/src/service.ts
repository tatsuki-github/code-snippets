import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { toJstDate, addDays } from './lib/jpHolidays';
import { agingReport, limitationStatus, type LimitationEvent } from './lib/receivables';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'open' | 'paid' | 'written_off';
const flow = defineMachine<Status, 'settle' | 'write_off', undefined>({
  initial: 'open', final: ['paid', 'written_off'],
  transitions: [{ from: 'open', event: 'settle', to: 'paid' }, { from: 'open', event: 'write_off', to: 'written_off' }],
});

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const claim = (id: string) => { const r = db.prepare('SELECT * FROM claims WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '債権が見つかりません'); return r; };
  const events = (id: string): LimitationEvent[] => (db.prepare('SELECT kind, on_date FROM claim_events WHERE claim_id = ? ORDER BY on_date, id').all(id) as Row[]).map((e) => ({ kind: e.kind, on: e.on_date }));
  const view = (r: Row, asOf = today()) => ({ id: r.id, number: r.number, customerId: r.customer_id, amount: r.amount, balance: r.balance, dueOn: r.due_on, status: r.status, limitation: limitationStatus({ dueOn: r.due_on }, events(r.id), asOf) });
  const move = (r: Row, e: 'settle' | 'write_off') => {
    let next: Status;
    try { next = flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の債権では、この操作はできません`); throw err; }
    return next;
  };

  const addCustomer = (a: Actor, name: string) => write(a, () => {
    try { return { id: Number(db.prepare('INSERT INTO customers (name) VALUES (?)').run(name).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の取引先があります'); throw e; }
  });
  const addClaim = (a: Actor, i: { customerId: number; amount: number; dueOn: string }) => write(a, () => {
    if (!db.prepare('SELECT 1 FROM customers WHERE id = ?').get(i.customerId)) throw new AppError('invalid', '取引先が見つかりません');
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'AR', period: 'year', width: 5 }, now());
    db.prepare("INSERT INTO claims (id, number, customer_id, amount, due_on, balance, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?)").run(id, number, i.customerId, i.amount, i.dueOn, i.amount, now().toISOString());
    return { id, number };
  });
  /** 入金。一部の弁済は債務の承認になり、時効が入金日から新たに進む。全額なら完済。 */
  const pay = (a: Actor, id: string, i: { amount: number; paidOn: string }) => write(a, () => {
    const r = claim(id);
    if (r.status !== 'open') throw new AppError('conflict', `「${r.status}」の債権には入金できません`);
    if (i.paidOn > today()) throw new AppError('invalid', '入金日が未来です');
    if (i.amount > r.balance) throw new AppError('invalid', '残高を超える入金です', { balance: r.balance });
    const left = r.balance - i.amount;
    db.prepare('INSERT INTO payments (id, claim_id, amount, paid_on, created_at) VALUES (?, ?, ?, ?, ?)').run(randomUUID(), id, i.amount, i.paidOn, now().toISOString());
    if (left === 0) db.prepare("UPDATE claims SET balance = 0, status = ? WHERE id = ?").run(move(r, 'settle'), id);
    else {
      db.prepare('UPDATE claims SET balance = ? WHERE id = ?').run(left, id);
      db.prepare("INSERT INTO claim_events (claim_id, kind, on_date, note) VALUES (?, 'acknowledge', ?, '一部の弁済')").run(id, i.paidOn);
    }
    return view(claim(id));
  });
  const record = (a: Actor, id: string, i: { kind: 'demand' | 'suit' | 'suit_ended' | 'judgment'; on: string }) => write(a, () => {
    const r = claim(id);
    if (r.status !== 'open') throw new AppError('conflict', `「${r.status}」の債権には記録できません`);
    if (i.on > today()) throw new AppError('invalid', '日付が未来です');
    const now0 = limitationStatus({ dueOn: r.due_on }, events(id), i.on);
    if ((i.kind === 'suit_ended' || i.kind === 'judgment') && now0.status !== 'suspended') throw new AppError('conflict', '訴訟が係属していません');
    if (i.kind === 'suit' && now0.status === 'suspended') throw new AppError('conflict', 'すでに訴訟が係属しています');
    db.prepare('INSERT INTO claim_events (claim_id, kind, on_date) VALUES (?, ?, ?)').run(id, i.kind, i.on);
    return view(claim(id));
  });
  /** 貸倒処理。時効が完成している債権は誰でも、そうでなければ管理者が理由を付けて行う。 */
  const writeOff = (a: Actor, id: string, reason: string) => write(a, () => {
    const r = claim(id);
    const lim = limitationStatus({ dueOn: r.due_on }, events(id), today());
    if (lim.status !== 'expired' && a.role !== 'admin') throw new AppError('forbidden', '時効が完成していない債権の貸倒は管理者だけができます');
    db.prepare('UPDATE claims SET status = ?, written_off_reason = ? WHERE id = ?').run(move(r, 'write_off'), reason, id);
    return view(claim(id));
  });

  const get = (id: string) => view(claim(id));
  const open = () => (db.prepare("SELECT * FROM claims WHERE status = 'open' ORDER BY due_on, id").all() as Row[]);
  const aging = (asOf = today()) => agingReport(open().map((r) => ({ customerId: String(r.customer_id), dueOn: r.due_on, balance: r.balance })), asOf);
  const agingCsv = (asOf = today()) => {
    const r = aging(asOf);
    const cols = ['not_due', 'd1_30', 'd31_60', 'd61_90', 'd91_plus'] as const;
    return stringifyCsv([['取引先', '期限前', '1〜30日', '31〜60日', '61〜90日', '91日以上'], ...Object.entries(r.byCustomer).map(([c, b]) => [c, ...cols.map((k) => b[k])]), ['合計', ...cols.map((k) => r.total[k])]], { bom: true });
  };
  /** 時効の管理表。完成日が within 日以内のもの(完成済みを含む)を、完成日の早い順に。訴訟中は除く。 */
  const watch = (within = 180, asOf = today()) => open().map((r) => view(r, asOf)).filter((c) => c.limitation.expiresOn !== null && c.limitation.expiresOn <= addDays(asOf, within))
    .sort((x, y) => (x.limitation.expiresOn! < y.limitation.expiresOn! ? -1 : x.limitation.expiresOn! > y.limitation.expiresOn! ? 1 : x.number < y.number ? -1 : 1));
  return { addCustomer, addClaim, pay, record, writeOff, get, aging, agingCsv, watch };
}
