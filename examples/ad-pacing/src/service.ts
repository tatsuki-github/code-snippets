import type { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, toJstDate } from './lib/jpHolidays';
import { canSpend, dailyAllowance, expectedSpend, pacingStatus, serveProbability, withinPace } from './lib/budgetPacing';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
/** リクエスト ID から 0 以上 1 未満の値を決める(同じ ID は同じ値。乱数に頼らず再現できる) */
const unit = (id: string) => createHash('sha256').update(id).digest().readUInt32BE(0) / 2 ** 32;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor | null, fn: () => T): T => withActor(db, a ? `user:${a.userId}` : 'adserver', () => transaction(db, fn));
  const jstNow = () => { const j = new Date(now().getTime() + 9 * 3600_000).toISOString(); return { date: j.slice(0, 10), minutes: Number(j.slice(11, 13)) * 60 + Number(j.slice(14, 16)) + Number(j.slice(17, 19)) / 60 }; };
  const campaign = (id: string) => { const r = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', 'キャンペーンが見つかりません'); return r; };
  const spentOn = (id: string, date: string) => (db.prepare('SELECT spent FROM spend WHERE campaign_id = ? AND date_jst = ?').get(id, date) as Row | undefined)?.spent ?? 0;

  const create = (a: Actor, i: { name: string; dailyBudget?: number; totalBudget?: number; startOn: string; endOn: string; hourWeights?: number[] }) => write(a, () => {
    if ((i.dailyBudget === undefined) === (i.totalBudget === undefined)) throw new AppError('invalid', 'dailyBudget か totalBudget のどちらか一方を指定してください');
    if (i.endOn < i.startOn) throw new AppError('invalid', '終了日が開始日より前です');
    const w = i.hourWeights ?? Array.from({ length: 24 }, () => 1);
    try { expectedSpend(1, 0, w); } catch (e) { throw new AppError('invalid', (e as Error).message); }
    const id = randomUUID();
    db.prepare('INSERT INTO campaigns (id, name, daily_budget, total_budget, start_on, end_on, hour_weights) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, i.name, i.dailyBudget ?? null, i.totalBudget ?? null, i.startOn, i.endOn, JSON.stringify(w));
    return { id };
  });
  /** 今日の予算: 日予算ならそのまま、期間予算なら昨日までの消化を引いた残りを残り日数で均等に(1 日の上限は平均の 1.25 倍) */
  const todaysBudget = (c: Row, date: string) => {
    if (c.daily_budget !== null) return c.daily_budget as number;
    const total = daysBetween(c.start_on, c.end_on) + 1;
    const left = daysBetween(date, c.end_on) + 1;
    const before = (db.prepare('SELECT COALESCE(SUM(spent), 0) AS n FROM spend WHERE campaign_id = ? AND date_jst < ?').get(c.id, date) as Row).n as number;
    return dailyAllowance({ totalBudget: c.total_budget, spentTotal: before, daysLeft: left, totalDays: total });
  };
  const state = (c: Row, date: string, minutes: number) => {
    const budget = todaysBudget(c, date);
    const spent = spentOn(c.id, date);
    const expected = expectedSpend(budget, minutes, JSON.parse(c.hour_weights));
    const { ratio, status } = pacingStatus(spent, expected);
    return { date, budget, spent, expected, ratio, status, probability: serveProbability(ratio, { minRate: 0.01 }) };
  };

  /** 配信の判断。期間外・予算超過は配信しない。使いすぎなら確率を絞る。同じ requestId は同じ判断を返し、二重に消化しない。 */
  const auction = (id: string, i: { requestId: string; cost: number }) => write(null, () => {
    const c = campaign(id);
    const prev = db.prepare('SELECT * FROM decisions WHERE campaign_id = ? AND request_id = ?').get(id, i.requestId) as Row | undefined;
    if (prev) return { serve: prev.served === 1, reason: prev.reason as string, duplicate: true };
    const { date, minutes } = jstNow();
    let serve = false; let reason: string;
    if (!c.active || date < c.start_on || date > c.end_on) reason = 'inactive';
    else {
      const s = state(c, date, minutes);
      if (!canSpend(s.spent, i.cost, s.budget)) reason = 'budget';
      // 硬い門: 消化が期待 + 日予算の 1% を超えて先行しない。確率は、門の中で配信が間欠になりすぎないための絞り(ratio が 1 を超えたら)
      else if (!withinPace(s.spent, i.cost, s.expected, Math.max(i.cost, Math.floor(s.budget / 100)))) reason = 'paced';
      else if (unit(`${id}:${i.requestId}`) >= s.probability) reason = 'paced';
      else { serve = true; reason = 'served'; }
    }
    db.prepare('INSERT INTO decisions (campaign_id, request_id, date_jst, cost, served, reason, at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, i.requestId, date, i.cost, serve ? 1 : 0, reason, now().toISOString());
    if (serve) db.prepare('INSERT INTO spend (campaign_id, date_jst, spent) VALUES (?, ?, ?) ON CONFLICT (campaign_id, date_jst) DO UPDATE SET spent = spent + excluded.spent').run(id, date, i.cost);
    return { serve, reason, duplicate: false };
  });
  /** 無効なトラフィックの戻し。1 件につき 1 回だけ、その日の消化から引く。 */
  const refund = (a: Actor, id: string, requestId: string) => write(a, () => {
    campaign(id);
    const d = db.prepare('SELECT * FROM decisions WHERE campaign_id = ? AND request_id = ?').get(id, requestId) as Row | undefined;
    if (!d || d.served !== 1) throw new AppError('not_found', '配信した記録がありません');
    if (d.refunded) throw new AppError('conflict', 'すでに戻し済みです');
    db.prepare('UPDATE decisions SET refunded = 1 WHERE campaign_id = ? AND request_id = ?').run(id, requestId);
    db.prepare('UPDATE spend SET spent = spent - ? WHERE campaign_id = ? AND date_jst = ?').run(d.cost, id, d.date_jst);
    return { refunded: d.cost };
  });
  const pacing = (id: string) => { const c = campaign(id); const { date, minutes } = jstNow(); const s = state(c, date, minutes); return { ...s, ratio: Number.isFinite(s.ratio) ? Math.round(s.ratio * 1000) / 1000 : null, active: c.active === 1 && date >= c.start_on && date <= c.end_on }; };
  return { create, auction, refund, pacing, daysLeft: (c: string) => daysBetween(jstNow().date, campaign(c).end_on) + 1, addDays };
}
