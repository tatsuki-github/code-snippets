import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { addDays, addMonths, toJstDate } from './lib/jpHolidays';
import { nextGrade, premium, refundOnCancel } from './lib/insuranceRating';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'active' | 'cancelled' | 'renewed';
const flow = defineMachine<Status, 'cancel' | 'renew', undefined>({
  initial: 'active', final: ['cancelled', 'renewed'],
  transitions: [{ from: 'active', event: 'cancel', to: 'cancelled' }, { from: 'active', event: 'renew', to: 'renewed' }],
});
/** 等級ごとの保険料の係数(例。実際は保険会社の料率表) */
export const gradeFactor = (grade: number) => Math.max(0.4, Math.round((1.3 - 0.045 * (grade - 1)) * 1000) / 1000);
/** 満期の何日前から更新できるか */
const RENEW_WINDOW_DAYS = 60;
const endOf = (start: string) => addDays(addMonths(start, 12), -1);

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const row = (id: string) => { const r = db.prepare('SELECT * FROM policies WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '契約が見つかりません'); return r; };
  const move = (r: Row, e: 'cancel' | 'renew'): Status => {
    try { return flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の契約では、この操作はできません`); throw err; }
  };
  const claimsOf = (id: string) => db.prepare('SELECT kind, occurred_on AS occurredOn FROM claims WHERE policy_id = ? ORDER BY occurred_on, id').all(id) as { kind: string; occurredOn: string }[];
  const view = (r: Row) => ({
    id: r.id, number: r.number, insured: r.insured, startOn: r.start_on, endOn: r.end_on, grade: r.grade, premium: r.premium,
    status: r.status === 'active' && today() > r.end_on ? 'expired' : r.status, ...(r.refund !== null ? { cancelledOn: r.cancelled_on, refund: r.refund } : {}), claims: claimsOf(r.id),
  });
  const insert = (i: { insured: string; startOn: string; grade: number; basePremium: number; previousId?: string }) => {
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'PL', period: 'year', width: 5 }, now());
    const prem = premium(i.basePremium, [gradeFactor(i.grade)]);
    db.prepare("INSERT INTO policies (id, number, insured, start_on, end_on, grade, base_premium, premium, status, previous_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)")
      .run(id, number, i.insured, i.startOn, endOf(i.startOn), i.grade, i.basePremium, prem, i.previousId ?? null, now().toISOString());
    return id;
  };

  const create = (a: Actor, i: { insured: string; startOn: string; grade: number; basePremium: number }) => write(a, () => view(row(insert(i))));
  const get = (id: string) => view(row(id));
  const claim = (a: Actor, id: string, i: { kind: 'three' | 'one' | 'nocount'; occurredOn: string }) => write(a, () => {
    const r = row(id);
    if (r.status !== 'active') throw new AppError('conflict', `「${r.status}」の契約には事故を記録できません`);
    if (i.occurredOn < r.start_on || i.occurredOn > r.end_on) throw new AppError('invalid', '事故の日が保険期間の外です');
    if (i.occurredOn > today()) throw new AppError('invalid', '事故の日が未来です');
    db.prepare('INSERT INTO claims (policy_id, kind, occurred_on) VALUES (?, ?, ?)').run(id, i.kind, i.occurredOn);
    return view(row(id));
  });
  /** 解約。短期料率で保険会社が受け取る分を引いた残りを返戻する。解約日は保険期間の中(満期日の翌日 = 満了を含む)。 */
  const cancel = (a: Actor, id: string, on: string) => write(a, () => {
    const r = row(id);
    const next = move(r, 'cancel');
    if (on < r.start_on || on > addDays(r.end_on, 1)) throw new AppError('invalid', '解約日が保険期間の外です');
    const res = refundOnCancel(r.premium, r.start_on, r.end_on, on);
    db.prepare('UPDATE policies SET status = ?, cancelled_on = ?, refund = ? WHERE id = ?').run(next, on, res.refund, id);
    return { ...view(row(id)), retained: res.retained, shortRate: res.rate };
  });
  /** 更新。満期の 60 日前から満期日まで。事故の記録から次の等級を決め、翌日から 1 年の新しい契約を作る。 */
  const renew = (a: Actor, id: string, basePremium: number) => write(a, () => {
    const r = row(id);
    const next = move(r, 'renew');
    if (today() > r.end_on) throw new AppError('conflict', '満期を過ぎています');
    if (today() < addDays(r.end_on, -RENEW_WINDOW_DAYS)) throw new AppError('invalid', `更新は満期の ${RENEW_WINDOW_DAYS} 日前からです`, { from: addDays(r.end_on, -RENEW_WINDOW_DAYS) });
    const cs = claimsOf(id);
    const grade = nextGrade(r.grade, { threeDown: cs.filter((c) => c.kind === 'three').length, oneDown: cs.filter((c) => c.kind === 'one').length, noCount: cs.filter((c) => c.kind === 'nocount').length });
    const newId = insert({ insured: r.insured, startOn: addDays(r.end_on, 1), grade, basePremium, previousId: id });
    db.prepare('UPDATE policies SET status = ? WHERE id = ?').run(next, id);
    return view(row(newId));
  });
  /** 満期が近い契約(更新の案内用)。更新済み・解約済みは除く。 */
  const expiring = (within = 60) => (db.prepare("SELECT * FROM policies WHERE status = 'active' AND end_on >= ? AND end_on <= ? ORDER BY end_on, number").all(today(), addDays(today(), within)) as Row[]).map(view);
  const expiringCsv = (within?: number) => stringifyCsv([['契約番号', '契約者', '満期日', '等級', '年間保険料'], ...expiring(within).map((p) => [p.number, p.insured, p.endOn, p.grade, p.premium])], { bom: true, guardFormulas: true });
  return { create, get, claim, cancel, renew, expiring, expiringCsv };
}
