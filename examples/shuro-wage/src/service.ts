import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { addMonths, toJstDate } from './lib/jpHolidays';
import { averageMonthlyWage, distributeWages } from './lib/wageShare';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const daysInMonth = (ym: string) => { const [y, m] = ym.split('-').map(Number) as [number, number]; return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
/** 月の利用日数の上限(原則、その月の日数 − 8 日) */
export const maxUseDays = (ym: string) => daysInMonth(ym) - 8;
const monthOf = (date: string) => date.slice(0, 7);

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const setting = (k: string) => Number((db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as Row).value);
  const member = (id: number) => { const r = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '利用者が見つかりません'); return r; };
  const closed = (ym: string) => db.prepare('SELECT 1 FROM closings WHERE month = ?').get(ym) !== undefined;
  const assertOpen = (ym: string) => { if (closed(ym)) throw new AppError('conflict', `${ym} は締め済みです`); };

  const addMember = (a: Actor, name: string) => write(a, () => ({ id: Number(db.prepare('INSERT INTO members (name) VALUES (?)').run(name).lastInsertRowid) }));
  /** 出席。minutes は作業時間(分)。0 なら記録を消す(欠席)。利用日数の上限を超える日は 409。締め済みの月は 409。 */
  const attend = (a: Actor, memberId: number, i: { date: string; minutes: number }) => write(a, () => {
    member(memberId);
    if (i.date > today()) throw new AppError('invalid', '日付が未来です');
    const ym = monthOf(i.date);
    assertOpen(ym);
    const exists = db.prepare('SELECT 1 FROM attendance WHERE member_id = ? AND date = ?').get(memberId, i.date) !== undefined;
    if (i.minutes === 0) { db.prepare('DELETE FROM attendance WHERE member_id = ? AND date = ?').run(memberId, i.date); return { date: i.date, minutes: 0 }; }
    if (!exists) {
      const used = (db.prepare("SELECT COUNT(*) AS n FROM attendance WHERE member_id = ? AND substr(date, 1, 7) = ?").get(memberId, ym) as Row).n as number;
      if (used + 1 > maxUseDays(ym)) throw new AppError('conflict', `利用日数の上限(${maxUseDays(ym)} 日)を超えます`, { used, max: maxUseDays(ym) });
    }
    db.prepare('INSERT INTO attendance (member_id, date, minutes) VALUES (?, ?, ?) ON CONFLICT (member_id, date) DO UPDATE SET minutes = excluded.minutes').run(memberId, i.date, i.minutes);
    return { date: i.date, minutes: i.minutes };
  });
  const addEntry = (a: Actor, i: { month: string; kind: 'income' | 'expense'; amount: number; memo?: string }) => write(a, () => {
    assertOpen(i.month);
    return { id: Number(db.prepare('INSERT INTO entries (month, kind, amount, memo, created_at) VALUES (?, ?, ?, ?, ?)').run(i.month, i.kind, i.amount, i.memo ?? null, now().toISOString()).lastInsertRowid) };
  });
  const prevMonth = (ym: string) => addMonths(`${ym}-01`, -1).slice(0, 7);

  /**
   * 月次の締め。工賃のプール = 生産活動収入 − 必要経費 (+ 前月から繰り越した端数)。マイナスなら 0。
   * 作業時間に比例して分け、最低工賃月額に満たない人は引き上げる。プールが足りなければ事業所が補填する額(shortfall)を記録する。
   */
  const close = (a: Actor, ym: string) => write(a, () => {
    assertOpen(ym);
    if (ym > today().slice(0, 7)) throw new AppError('invalid', '先の月は締められません');
    const sum = (kind: string) => (db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM entries WHERE month = ? AND kind = ?').get(ym, kind) as Row).n as number;
    const income = sum('income'); const expense = sum('expense');
    const carry = (db.prepare('SELECT carryover FROM closings WHERE month = ?').get(prevMonth(ym)) as Row | undefined)?.carryover ?? 0;
    const pool = Math.max(0, income - expense) + carry;
    const workers = (db.prepare("SELECT member_id AS id, SUM(minutes) AS minutes FROM attendance WHERE substr(date, 1, 7) = ? GROUP BY member_id ORDER BY member_id").all(ym) as Row[]).map((r) => ({ id: String(r.id), minutes: r.minutes as number }));
    const r = distributeWages(pool, workers, { floor: setting('min_wage'), unit: setting('unit') });
    db.prepare("INSERT INTO closings (month, status, income, expense, pool, shortfall, carryover, closed_at) VALUES (?, 'closed', ?, ?, ?, ?, ?, ?)").run(ym, income, expense, pool, r.shortfall, r.carryover, now().toISOString());
    for (const w of workers) db.prepare('INSERT INTO wages (month, member_id, minutes, amount) VALUES (?, ?, ?, ?)').run(ym, Number(w.id), w.minutes, r.shares.find((s) => s.id === w.id)!.amount);
    return get(ym);
  });
  const get = (ym: string) => {
    const c = db.prepare('SELECT * FROM closings WHERE month = ?').get(ym) as Row | undefined;
    if (!c) throw new AppError('not_found', `${ym} はまだ締めていません`);
    const wages = (db.prepare('SELECT w.*, m.name FROM wages w JOIN members m ON m.id = w.member_id WHERE w.month = ? ORDER BY w.member_id').all(ym) as Row[]).map((w) => ({ memberId: w.member_id, name: w.name, minutes: w.minutes, amount: w.amount }));
    return { month: ym, income: c.income, expense: c.expense, pool: c.pool, shortfall: c.shortfall, carryover: c.carryover, paid: wages.reduce((s, w) => s + w.amount, 0), wages };
  };
  const paymentsCsv = (ym: string) => stringifyCsv([['氏名', '工賃(円)'], ...get(ym).wages.map((w) => [w.name, w.amount])], { bom: true, guardFormulas: true });
  /** 平均工賃月額(年度 = 4 月〜翌年 3 月。締め済みの月だけ)。 */
  const averageWage = (fiscalYear: number) => {
    const months = Array.from({ length: 12 }, (_, i) => `${i < 9 ? fiscalYear : fiscalYear + 1}-${String(((i + 3) % 12) + 1).padStart(2, '0')}`);
    const closedMonths = months.filter(closed);
    const users = closedMonths.map((m) => (db.prepare('SELECT COUNT(*) AS n FROM wages WHERE month = ? AND minutes > 0').get(m) as Row).n as number);
    const total = closedMonths.reduce((s, m) => s + (db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM wages WHERE month = ?').get(m) as Row).n, 0);
    return { fiscalYear, closedMonths, totalWages: total, personMonths: users.reduce((s, n) => s + n, 0), averageMonthlyWage: averageMonthlyWage(total, users) };
  };
  return { addMember, attend, addEntry, close, get, paymentsCsv, averageWage };
}
