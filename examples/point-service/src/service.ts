import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { toJstDate } from './lib/jpHolidays';
import { balance, dueToExpire, expiringSoon, expiryOf, reverse, spend, type Allocation, type ExpiryRule, type Lot } from './lib/pointLedger';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
/** 付与から 12 か月後の月末まで有効。100 円ごとに 1 ポイント */
export const RULE: ExpiryRule = { months: 12, toMonthEnd: true };
const YEN_PER_POINT = 100;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const member = (id: number) => { const r = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '会員が見つかりません'); return r; };
  const lotsOf = (memberId: number): Lot[] => (db.prepare('SELECT * FROM lots WHERE member_id = ? ORDER BY granted_on, id').all(memberId) as Row[]).map((r) => ({ id: r.id, grantedOn: r.granted_on, expiresOn: r.expires_on, points: r.points, remaining: r.remaining }));
  const saveRemaining = (lots: Lot[]) => { for (const l of lots) db.prepare('UPDATE lots SET remaining = ? WHERE id = ? AND remaining <> ?').run(l.remaining, l.id, l.remaining); };
  const logged = (memberId: number, kind: string, reference: string) => db.prepare('SELECT * FROM ledger WHERE member_id = ? AND kind = ? AND reference = ?').get(memberId, kind, reference) as Row | undefined;
  const entry = (memberId: number, kind: string, reference: string, points: number, allocations?: Allocation[]) =>
    db.prepare('INSERT INTO ledger (member_id, kind, reference, points, allocations, on_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(memberId, kind, reference, points, allocations ? JSON.stringify(allocations) : null, today(), now().toISOString());

  const addMember = (a: Actor, name: string) => write(a, () => ({ id: Number(db.prepare('INSERT INTO members (name) VALUES (?)').run(name).lastInsertRowid) }));
  /** 購入額に応じた付与。同じ reference(注文番号)の再送は二重に付与せず前回の結果を返す。 */
  const earn = (a: Actor, memberId: number, i: { reference: string; amountYen: number }) => write(a, () => {
    member(memberId);
    const prev = logged(memberId, 'earn', i.reference);
    if (prev) return { points: prev.points, duplicate: true };
    const points = Math.floor(i.amountYen / YEN_PER_POINT);
    if (points <= 0) return { points: 0, duplicate: false };
    const on = today();
    db.prepare('INSERT INTO lots (id, member_id, granted_on, expires_on, points, remaining, reference) VALUES (?, ?, ?, ?, ?, ?, ?)').run(randomUUID(), memberId, on, expiryOf(on, RULE), points, points, i.reference);
    entry(memberId, 'earn', i.reference, points);
    return { points, duplicate: false };
  });
  /** 利用。期限の近いロットから使う。足りなければ何も使わず 409。同じ reference の再送は前回の結果を返す。 */
  const use = (a: Actor, memberId: number, i: { reference: string; points: number }) => write(a, () => {
    member(memberId);
    const prev = logged(memberId, 'spend', i.reference);
    if (prev) return { points: prev.points, allocations: JSON.parse(prev.allocations) as Allocation[], duplicate: true };
    const r = spend(lotsOf(memberId), i.points, today());
    if (!r.ok) throw new AppError('conflict', 'ポイントが足りません', { shortfall: r.shortfall, available: r.available });
    saveRemaining(r.lots);
    entry(memberId, 'spend', i.reference, i.points, r.allocations);
    return { points: i.points, allocations: r.allocations, duplicate: false };
  });
  /** 返品による戻し。利用の reference を指定する。元のロットが有効なら元へ、失効していれば新しい有効期限のロットで戻す。1 回だけ。 */
  const giveBack = (a: Actor, memberId: number, spendReference: string) => write(a, () => {
    member(memberId);
    const orig = logged(memberId, 'spend', spendReference);
    if (!orig) throw new AppError('not_found', '戻す利用が見つかりません');
    if (logged(memberId, 'reverse', spendReference)) throw new AppError('conflict', 'すでに戻し済みです');
    const before = lotsOf(memberId);
    const r = reverse(before, JSON.parse(orig.allocations) as Allocation[], today(), { expired: 'renew', rule: RULE, newLotId: randomUUID() });
    saveRemaining(r.lots.slice(0, before.length));
    const added = r.lots.slice(before.length);
    for (const l of added) db.prepare('INSERT INTO lots (id, member_id, granted_on, expires_on, points, remaining, reference) VALUES (?, ?, ?, ?, ?, ?, ?)').run(l.id, memberId, l.grantedOn, l.expiresOn, l.points, l.remaining, `reverse:${spendReference}`);
    entry(memberId, 'reverse', spendReference, orig.points);
    return { restored: r.restored, renewed: r.renewed };
  });
  /** 日次の失効バッチ。期限の翌日以降のロットの残りを 0 にして台帳に記録する。何度流しても同じ(冪等)。 */
  const expireAll = (a: Actor) => write(a, () => {
    let lots = 0; let points = 0;
    for (const m of db.prepare('SELECT id FROM members ORDER BY id').all() as Row[]) {
      const due = dueToExpire(lotsOf(m.id), today());
      for (const d of due) {
        db.prepare('UPDATE lots SET remaining = 0 WHERE id = ?').run(d.lotId);
        entry(m.id, 'expire', d.lotId, d.points);
        lots++; points += d.points;
      }
    }
    return { lots, points };
  });
  const balanceOf = (memberId: number, on = today()) => { member(memberId); return { memberId, on, balance: balance(lotsOf(memberId), on) }; };
  const expiring = (memberId: number, days = 60) => { member(memberId); return { memberId, expiring: expiringSoon(lotsOf(memberId), today(), days) }; };
  const ledger = (memberId: number) => { member(memberId); return db.prepare('SELECT kind, reference, points, on_date AS onDate FROM ledger WHERE member_id = ? ORDER BY id').all(memberId) as Row[]; };
  const ledgerCsv = (memberId: number) => stringifyCsv([['日付', '種別', '参照', 'ポイント'], ...ledger(memberId).map((x) => [x.onDate, x.kind, x.reference, x.points])], { bom: true, guardFormulas: true });
  return { addMember, earn, use, giveBack, expireAll, balanceOf, expiring, ledger, ledgerCsv };
}
