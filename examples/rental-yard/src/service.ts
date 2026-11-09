import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { isHoliday, toJstDate } from './lib/jpHolidays';
import { rentalCharge, type Terms } from './lib/rentalFee';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
/** 課金しない日: 日曜・祝日・年末年始(12/29〜1/3) */
export const isClosed = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0 || isHoliday(d) || d.slice(5) >= '12-29' || d.slice(5) <= '01-03';
const termsOf = (i: Row): Terms => ({ dailyRate: i.daily_rate, blocks: [...(i.week_rate !== null ? [{ days: 6, rate: i.week_rate, label: '週額' }] : []), ...(i.month_rate !== null ? [{ days: 26, rate: i.month_rate, label: '月額' }] : [])] });

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const rental = (id: string) => { const r = db.prepare('SELECT * FROM rentals WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '貸出が見つかりません'); return r; };
  const item = (code: string) => { const r = db.prepare('SELECT * FROM items WHERE code = ?').get(code) as Row | undefined; if (!r) throw new AppError('invalid', `建材が見つかりません: ${code}`); return r; };
  /** 貸出中の数量(全ての貸出の明細 − 返却済み。紛失も貸出中から外れる) */
  const outQty = (code: string) => (db.prepare('SELECT COALESCE((SELECT SUM(qty) FROM rental_lines WHERE item_code = ?), 0) - COALESCE((SELECT SUM(qty) FROM returns WHERE item_code = ?), 0) AS n').get(code, code) as Row).n as number;
  const available = (code: string) => item(code).stock - outQty(code);

  const addItem = (a: Actor, i: { code: string; name: string; stock: number; dailyRate: number; weekRate?: number; monthRate?: number; replacement?: number }) => write(a, () => {
    try { db.prepare('INSERT INTO items (code, name, stock, daily_rate, week_rate, month_rate, replacement) VALUES (?, ?, ?, ?, ?, ?, ?)').run(i.code, i.name, i.stock, i.dailyRate, i.weekRate ?? null, i.monthRate ?? null, i.replacement ?? 0); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE') || String((e as Error).message).includes('PRIMARY')) throw new AppError('conflict', '同じコードの建材があります'); throw e; }
    return { code: i.code };
  });
  const addCustomer = (a: Actor, name: string) => write(a, () => ({ id: Number(db.prepare('INSERT INTO customers (name) VALUES (?)').run(name).lastInsertRowid) }));
  /** 貸出。在庫(総数 − 貸出中)を超える数量は 409(トランザクションの中で数えるので同時の貸出でも超えない)。 */
  const lend = (a: Actor, i: { customerId: number; outOn: string; plannedReturnOn: string; lines: { code: string; qty: number }[] }) => write(a, () => {
    if (!db.prepare('SELECT 1 FROM customers WHERE id = ?').get(i.customerId)) throw new AppError('invalid', 'お客様が見つかりません');
    if (i.plannedReturnOn < i.outOn) throw new AppError('invalid', '返却予定日が貸出日より前です');
    if (new Set(i.lines.map((l) => l.code)).size !== i.lines.length) throw new AppError('invalid', '建材が重複しています');
    const short: { code: string; requested: number; available: number }[] = [];
    for (const l of i.lines) { const av = available(l.code); if (l.qty > av) short.push({ code: l.code, requested: l.qty, available: av }); }
    if (short.length) throw new AppError('conflict', '在庫が足りません', { short });
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'RT', period: 'month', width: 5 }, now());
    db.prepare('INSERT INTO rentals (id, number, customer_id, out_on, planned_return_on, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, number, i.customerId, i.outOn, i.plannedReturnOn, now().toISOString());
    for (const l of i.lines) db.prepare('INSERT INTO rental_lines (rental_id, item_code, qty) VALUES (?, ?, ?)').run(id, l.code, l.qty);
    return { id, number };
  });
  const outstanding = (rentalId: string, code: string) => ((db.prepare('SELECT qty FROM rental_lines WHERE rental_id = ? AND item_code = ?').get(rentalId, code) as Row | undefined)?.qty ?? 0) - ((db.prepare('SELECT COALESCE(SUM(qty), 0) AS n FROM returns WHERE rental_id = ? AND item_code = ?').get(rentalId, code) as Row).n as number);
  /** 返却(一部返却可)。返却日までの料金を数量ぶん計算する(日曜・祝日・年末年始は課金しない、最も安い日額/週額/月額)。紛失は弁償額を請求。 */
  const giveBack = (a: Actor, rentalId: string, i: { code: string; qty: number; returnedOn: string; lost?: boolean }) => write(a, () => {
    const r = rental(rentalId);
    const it = item(i.code);
    const left = outstanding(rentalId, i.code);
    if (left <= 0) throw new AppError('conflict', 'この建材は全て返却済みです');
    if (i.qty > left) throw new AppError('invalid', '返却数が貸出中の数量を超えています', { outstanding: left });
    if (i.returnedOn < r.out_on) throw new AppError('invalid', '返却日が貸出日より前です');
    if (i.returnedOn > today()) throw new AppError('invalid', '返却日が未来です');
    const c = rentalCharge({ outOn: r.out_on, returnOn: i.returnedOn, plannedReturnOn: r.planned_return_on }, termsOf(it), isClosed);
    const rentalFee = c.rental * i.qty; const overdue = c.overdue * i.qty; const comp = i.lost ? it.replacement * i.qty : 0;
    db.prepare('INSERT INTO returns (rental_id, item_code, qty, returned_on, lost, rental_fee, overdue_fee, compensation, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(rentalId, i.code, i.qty, i.returnedOn, i.lost ? 1 : 0, rentalFee, overdue, comp, now().toISOString());
    // 紛失した分は在庫から外す(貸出中から外れて戻らない)
    if (i.lost) db.prepare('UPDATE items SET stock = stock - ? WHERE code = ?').run(i.qty, i.code);
    return { rentalFee, overdue, compensation: comp, total: rentalFee + overdue + comp, billableDays: c.billableDays, overdueDays: c.overdueDays };
  });
  /** 明細: 返却済みの料金 + 貸出中の分の「いまの日付まで」の見込み */
  const statement = (rentalId: string, asOf = today()) => {
    const r = rental(rentalId);
    const returned = db.prepare('SELECT item_code AS code, qty, returned_on AS returnedOn, lost, rental_fee AS rentalFee, overdue_fee AS overdueFee, compensation FROM returns WHERE rental_id = ? ORDER BY id').all(rentalId) as Row[];
    const open = (db.prepare('SELECT item_code AS code FROM rental_lines WHERE rental_id = ? ORDER BY item_code').all(rentalId) as Row[]).flatMap((l) => {
      const left = outstanding(rentalId, l.code);
      if (left <= 0) return [];
      const c = rentalCharge({ outOn: r.out_on, returnOn: asOf < r.out_on ? r.out_on : asOf, plannedReturnOn: r.planned_return_on }, termsOf(item(l.code)), isClosed);
      return [{ code: l.code, qty: left, accruedRental: c.rental * left, accruedOverdue: c.overdue * left, overdueDays: c.overdueDays }];
    });
    const charged = returned.reduce((s, x) => s + x.rentalFee + x.overdueFee + x.compensation, 0);
    const accrued = open.reduce((s, x) => s + x.accruedRental + x.accruedOverdue, 0);
    return { number: r.number, outOn: r.out_on, plannedReturnOn: r.planned_return_on, asOf, returned, open, charged, accrued, total: charged + accrued };
  };
  const statementCsv = (rentalId: string, asOf?: string) => { const s = statement(rentalId, asOf); return stringifyCsv([['区分', '建材', '数量', 'レンタル料', '延滞料', '弁償'], ...s.returned.map((x) => ['返却済み', x.code, x.qty, x.rentalFee, x.overdueFee, x.compensation]), ...s.open.map((x) => ['貸出中(見込み)', x.code, x.qty, x.accruedRental, x.accruedOverdue, 0])], { bom: true }); };
  return { addItem, addCustomer, lend, giveBack, statement, statementCsv, available };
}
