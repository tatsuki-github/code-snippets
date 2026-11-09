import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, isHoliday, toJstDate } from './lib/jpHolidays';
import { categoryOf, passUsable, rankOf, ticketPrice, type Advance, type Calendar, type PriceTable } from './lib/dayPricing';
import { taxInInclusive } from './lib/jpTax';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'clerk' };
type Row = Record<string, any>;
export const MAX_ADVANCE_DAYS = 180;
/** 取り消しの返金: 来園の 7 日前まで 100%、3〜6 日前は 50%、2 日前〜当日は 0%(例。実際は規約による) */
export const refundPct = (daysBefore: number) => (daysBefore >= 7 ? 100 : daysBefore >= 3 ? 50 : 0);

export type Settings = { calendar: Omit<Calendar, 'isHoliday'>; table: PriceTable; advance: Advance[]; blackoutRanks: string[]; defaultCapacity: number };

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };
  const settings = (): Settings => { const s = db.prepare('SELECT * FROM settings WHERE id = 1').get() as Row; return { calendar: JSON.parse(s.calendar_json), table: JSON.parse(s.table_json), advance: JSON.parse(s.advance_json), blackoutRanks: JSON.parse(s.blackout_json), defaultCapacity: s.default_capacity }; };
  const cal = (s: Settings): Calendar => ({ ...s.calendar, isHoliday });
  const capacityOn = (date: string, s = settings()) => ((db.prepare('SELECT capacity FROM capacity_overrides WHERE date = ?').get(date) as Row | undefined)?.capacity ?? s.defaultCapacity) as number;
  /** 入場者数: 有効な注文の幼児以外 + 年間パスの入場。幼児(無料)は定員に数えない */
  const soldOn = (date: string) => ((db.prepare("SELECT COUNT(*) AS n FROM order_guests g JOIN orders o ON o.id = g.order_id WHERE o.visit_date = ? AND o.status = 'confirmed' AND g.category != 'infant'").get(date) as Row).n as number) + ((db.prepare('SELECT COUNT(*) AS n FROM pass_entries WHERE date = ?').get(date) as Row).n as number);
  const isClosed = (date: string, s: Settings) => rankOf(date, cal(s)) === 'closed';

  /** 設定の更新(管理者)。カレンダーが返しうるすべてのランクが料金表に必要(休園は closed) */
  const setSettings = (a: Actor, i: Settings) => write(a, () => {
    adminOnly(a);
    const ranks = new Set<string>([i.calendar.weekdayRank, i.calendar.weekendRank, ...(i.calendar.holidayRank ? [i.calendar.holidayRank] : []), ...(i.calendar.seasons ?? []).map((x) => x.rank), ...Object.values(i.calendar.overrides ?? {})]);
    ranks.delete('closed');
    for (const r of ranks) if (!i.table[r]) throw new AppError('invalid', `料金表にないランクです: ${r}`);
    for (const x of i.calendar.seasons ?? []) if (x.to < x.from) throw new AppError('invalid', `期間が逆です: ${x.from}〜${x.to}`);
    db.prepare('UPDATE settings SET calendar_json = ?, table_json = ?, advance_json = ?, blackout_json = ?, default_capacity = ? WHERE id = 1').run(JSON.stringify(i.calendar), JSON.stringify(i.table), JSON.stringify(i.advance), JSON.stringify(i.blackoutRanks), i.defaultCapacity);
    return { ok: true };
  });
  const setCapacity = (a: Actor, date: string, capacity: number) => write(a, () => { adminOnly(a); db.prepare('INSERT INTO capacity_overrides (date, capacity) VALUES (?, ?) ON CONFLICT (date) DO UPDATE SET capacity = excluded.capacity').run(date, capacity); return { date, capacity }; });

  const checkVisit = (date: string, s: Settings) => {
    if (date < today()) throw new AppError('invalid', '過去の日は購入できません');
    if (date > addDays(today(), MAX_ADVANCE_DAYS)) throw new AppError('invalid', `購入できるのは ${MAX_ADVANCE_DAYS} 日先までです`);
    if (isClosed(date, s)) throw new AppError('conflict', 'この日は休園です');
  };
  /** 見積り: 来園日・生年月日から区分と金額(前売割引つき)。誕生日の前日に年をとる */
  const quote = (date: string, births: string[]) => {
    const s = settings(); checkVisit(date, s);
    const guests = births.map((b) => range(() => { const category = categoryOf(b, date); return ticketPrice(date, category, cal(s), s.table, { purchasedOn: today(), advance: s.advance }); }));
    const total = guests.reduce((t, g) => t + g.price, 0);
    return { date, rank: guests[0]?.rank ?? rankOf(date, cal(s)), guests, total, tax: taxInInclusive(total, 10), remaining: capacityOn(date, s) - soldOn(date) };
  };
  /** 購入。定員を超える場合は 409(残りを返す)。幼児は無料で定員に数えない */
  const buy = (a: Actor, i: { visitDate: string; births: string[] }) => write(a, () => {
    const q = quote(i.visitDate, i.births);
    const need = q.guests.filter((g) => g.category !== 'infant').length;
    if (need > q.remaining) throw new AppError('conflict', `定員に空きがありません(残り ${Math.max(0, q.remaining)} 人)`, { remaining: Math.max(0, q.remaining) });
    if (need === 0) throw new AppError('invalid', '幼児だけの購入はできません(保護者の入場券が必要です)');
    const id = Number(db.prepare('INSERT INTO orders (visit_date, purchased_on, total, tax, created_by) VALUES (?, ?, ?, ?, ?)').run(i.visitDate, today(), q.total, q.tax, a.userId).lastInsertRowid);
    q.guests.forEach((g, n) => db.prepare('INSERT INTO order_guests (order_id, n, birth_date, category, rank, base, discount_pct, price) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, n, i.births[n], g.category, g.rank, g.base, g.discountPct, g.price));
    return { id, total: q.total, tax: q.tax, guests: q.guests };
  });
  const cancel = (a: Actor, id: number) => write(a, () => {
    const o2 = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Row | undefined;
    if (!o2) throw new AppError('not_found', '注文が見つかりません');
    if (o2.status !== 'confirmed') throw new AppError('conflict', 'すでに取り消し済みです');
    const days = Math.round((Date.parse(o2.visit_date) - Date.parse(today())) / 86_400_000);
    if (days < 0) throw new AppError('conflict', '来園日を過ぎています');
    const pct = refundPct(days); const refund = Math.floor((o2.total * pct) / 100);
    db.prepare("UPDATE orders SET status = 'cancelled', refund = ? WHERE id = ?").run(refund, id);
    return { id, daysBefore: days, refundPct: pct, refund };
  });

  const addPass = (a: Actor, i: { holder: string; validFrom: string; validTo: string }) => write(a, () => {
    if (i.validTo < i.validFrom) throw new AppError('invalid', '期間が逆です');
    return { id: Number(db.prepare('INSERT INTO passes (holder, valid_from, valid_to) VALUES (?, ?, ?)').run(i.holder, i.validFrom, i.validTo).lastInsertRowid) };
  });
  /** 年間パスの入場(当日)。期間外・利用できないランクの日・同じ日の二重入場・定員超過は不可 */
  const passEntry = (a: Actor, passId: number) => write(a, () => {
    const p = db.prepare('SELECT * FROM passes WHERE id = ?').get(passId) as Row | undefined;
    if (!p) throw new AppError('not_found', 'パスが見つかりません');
    const date = today(); const s = settings();
    if (date < p.valid_from || date > p.valid_to) throw new AppError('conflict', 'パスの有効期間外です');
    if (isClosed(date, s)) throw new AppError('conflict', 'この日は休園です');
    const u = passUsable(date, cal(s), s.blackoutRanks);
    if (!u.usable) throw new AppError('conflict', `${u.rank} の日は年間パスをご利用いただけません`);
    if (soldOn(date) >= capacityOn(date, s)) throw new AppError('conflict', '定員に達しています');
    try { db.prepare('INSERT INTO pass_entries (pass_id, date) VALUES (?, ?)').run(passId, date); } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '本日はすでに入場済みです'); throw e; }
    return { passId, date, rank: u.rank };
  });
  /** 日付ごとの一覧: ランク・大人料金・定員の残り・休園 */
  const dates = (from: string, to: string) => {
    if (to < from) throw new AppError('invalid', '期間が逆です');
    const s = settings(); const out: object[] = [];
    for (let d = from, n = 0; d <= to; d = addDays(d, 1), n++) {
      if (n > 62) throw new AppError('invalid', '一度に見られるのは 62 日までです');
      const rank = rankOf(d, cal(s)); const closed = rank === 'closed';
      out.push({ date: d, rank, closed, adultPrice: closed ? null : s.table[rank]!.adult ?? null, remaining: closed ? 0 : capacityOn(d, s) - soldOn(d) });
    }
    return out;
  };
  return { setSettings, getSettings: settings, setCapacity, quote, buy, cancel, addPass, passEntry, dates };
}
