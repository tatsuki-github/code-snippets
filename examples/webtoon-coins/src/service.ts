import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { consume, episodeAccess, fullState, nextTicketAt, refill, type Access, type TicketRule, type TicketState, type Unlock } from './lib/waitFree';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'reader' };
type Row = Record<string, any>;
export const TICKET_UNLOCK_HOURS = 48;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const work = (id: number) => { const r = db.prepare('SELECT * FROM works WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '作品が見つかりません'); return r; };
  const episode = (id: number) => { const r = db.prepare('SELECT * FROM episodes WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '話が見つかりません'); return r; };
  const ruleOf = (w: Row): TicketRule => ({ max: w.ticket_max, intervalMin: w.ticket_interval_min });
  const balance = (userId: number) => ((db.prepare('SELECT COALESCE(SUM(delta), 0) AS b FROM coin_ledger WHERE user_id = ?').get(userId) as Row).b as number);
  const ticketState = (userId: number, w: Row, t: number): TicketState => {
    const r = db.prepare('SELECT tickets, since FROM ticket_states WHERE user_id = ? AND work_id = ?').get(userId, w.id) as Row | undefined;
    return r ? refill({ tickets: r.tickets, since: r.since }, t, ruleOf(w)) : fullState(ruleOf(w), t);
  };
  const saveTickets = (userId: number, w: Row, s: TicketState) => db.prepare('INSERT INTO ticket_states (user_id, work_id, tickets, since) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, work_id) DO UPDATE SET tickets = excluded.tickets, since = excluded.since').run(userId, w.id, s.tickets, s.since);
  const accessOf = (userId: number, ep: Row, w: Row, t: number): Access => {
    if (ep.released_at > t) return { allowed: false, via: null, priceCoins: ep.price_coins };
    const unlocks = (db.prepare('SELECT kind, until FROM unlocks WHERE user_id = ? AND episode_id = ?').all(userId, ep.id) as Row[]).map((u): Unlock => (u.kind === 'purchase' ? { kind: 'purchase' } : { kind: u.kind, until: u.until }));
    return episodeAccess({ no: ep.no, releasedAt: ep.released_at, priceCoins: ep.price_coins }, unlocks, t, { freeFirst: w.free_first, ...(w.free_after_days === null ? {} : { freeAfterDays: w.free_after_days }) });
  };

  const addWork = (a: Actor, i: { title: string; freeFirst?: number; freeAfterDays?: number; ticketMax?: number; ticketIntervalMin?: number }) => write(a, () => {
    adminOnly(a);
    try { return { id: Number(db.prepare('INSERT INTO works (title, free_first, free_after_days, ticket_max, ticket_interval_min) VALUES (?, ?, ?, ?, ?)').run(i.title, i.freeFirst ?? 0, i.freeAfterDays ?? null, i.ticketMax ?? 2, i.ticketIntervalMin ?? 1440).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ題名の作品があります'); throw e; }
  });
  const addEpisode = (a: Actor, workId: number, i: { no: number; title: string; releasedAt: string; priceCoins: number }) => write(a, () => {
    adminOnly(a); work(workId);
    try { return { id: Number(db.prepare('INSERT INTO episodes (work_id, no, title, released_at, price_coins) VALUES (?, ?, ?, ?, ?)').run(workId, i.no, i.title, Date.parse(i.releasedAt), i.priceCoins).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ話数があります'); throw e; }
  });

  /** コインの購入(決済の完了後に呼ぶ)。同じ決済番号の再送は一度だけ反映し、前回の結果を返す。内容が違えば 422 */
  const topup = (a: Actor, i: { coins: number; paymentRef: string }) => write(a, () => {
    const prev = db.prepare('SELECT user_id, delta FROM coin_ledger WHERE ref = ?').get(`pay:${i.paymentRef}`) as Row | undefined;
    if (prev) {
      if (prev.user_id !== a.userId || prev.delta !== i.coins) throw new AppError('invalid', '同じ決済番号で内容が違います');
      return { balance: balance(a.userId), replayed: true };
    }
    db.prepare('INSERT INTO coin_ledger (user_id, delta, reason, ref, at) VALUES (?, ?, ?, ?, ?)').run(a.userId, i.coins, 'topup', `pay:${i.paymentRef}`, now().getTime());
    return { balance: balance(a.userId), replayed: false };
  });
  const getBalance = (a: Actor) => ({ balance: balance(a.userId) });
  const tickets = (a: Actor, workId: number) => { const w = work(workId); const t = now().getTime(); const s = ticketState(a.userId, w, t); const n = nextTicketAt(s, t, ruleOf(w)); return { tickets: s.tickets, max: w.ticket_max, nextAt: n === null ? null : new Date(n).toISOString() }; };
  const access = (a: Actor, episodeId: number) => { const ep = episode(episodeId); const r = accessOf(a.userId, ep, work(ep.work_id), now().getTime()); return { ...r, ...(r.until ? { until: new Date(r.until).toISOString() } : {}), ...(r.freeAt ? { freeAt: new Date(r.freeAt).toISOString() } : {}) }; };

  /** 閲覧権を得る。ticket: 待てば無料のチケットを 1 枚使い 48 時間読める。coins: 値段を払って永続の閲覧権(二重払いは 409)。すでに読めるなら 409 */
  const unlock = (a: Actor, episodeId: number, method: 'ticket' | 'coins') => write(a, () => {
    const ep = episode(episodeId); const w = work(ep.work_id); const t = now().getTime();
    if (ep.released_at > t) throw new AppError('conflict', 'まだ公開前です');
    if (accessOf(a.userId, ep, w, t).allowed) throw new AppError('conflict', 'すでに読めます');
    if (method === 'ticket') {
      const r = consume(ticketState(a.userId, w, t), t, ruleOf(w));
      if (!r.ok) { saveTickets(a.userId, w, r.state); throw new AppError('conflict', `チケットがありません(次の回復まで ${Math.ceil(r.waitMs / 60_000)} 分)`, { waitMs: r.waitMs }); }
      saveTickets(a.userId, w, r.state);
      const until = t + TICKET_UNLOCK_HOURS * 3_600_000;
      db.prepare("INSERT INTO unlocks (user_id, episode_id, kind, until, at) VALUES (?, ?, 'ticket', ?, ?)").run(a.userId, episodeId, until, t);
      return { via: 'ticket', until: new Date(until).toISOString(), tickets: r.state.tickets };
    }
    const bal = balance(a.userId);
    if (bal < ep.price_coins) throw new AppError('conflict', `コインが足りません(残高 ${bal}、必要 ${ep.price_coins})`, { balance: bal, price: ep.price_coins });
    db.prepare('INSERT INTO coin_ledger (user_id, delta, reason, ref, at) VALUES (?, ?, ?, ?, ?)').run(a.userId, -ep.price_coins, 'purchase', `buy:${a.userId}:${episodeId}`, t);
    db.prepare("INSERT INTO unlocks (user_id, episode_id, kind, until, at) VALUES (?, ?, 'purchase', NULL, ?)").run(a.userId, episodeId, t);
    return { via: 'purchase', balance: bal - ep.price_coins };
  });
  return { addWork, addEpisode, topup, getBalance, tickets, access, unlock };
}
