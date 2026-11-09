import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { addMonths, toJstDate } from './lib/jpHolidays';
import { prorate } from './lib/proration';
import { planCharge, recommendPlan, tieredCharge, type Plan, type Tier } from './lib/tieredPricing';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
/** 通話料: 30 秒ごとに 22 円(1 通話ごとに 30 秒単位へ切り上げ) */
const CALL_TIERS: Tier[] = [{ upTo: null, price: 22, per: 30 }];
const toPlan = (r: Row): Plan => ({ id: r.id, base: r.base, includedUsage: r.included_mb, tiers: JSON.parse(r.tiers), ...(r.data_cap !== null ? { cap: r.data_cap } : {}) });
const lastDay = (ym: string) => { const [y, m] = ym.split('-').map(Number) as [number, number]; return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`; };

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const plan = (id: string): Plan => { const r = db.prepare('SELECT * FROM plans WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('invalid', 'プランが見つかりません'); return toPlan(r); };
  const sub = (id: number) => { const r = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '契約者が見つかりません'); return r; };
  const planFor = (subId: number, month: string) => (db.prepare('SELECT plan_id FROM subscriber_plans WHERE subscriber_id = ? AND from_month <= ? ORDER BY from_month DESC LIMIT 1').get(subId, month) as Row | undefined)?.plan_id as string | undefined;

  const subscribe = (a: Actor, i: { name: string; planId: string; startOn?: string }) => write(a, () => {
    plan(i.planId);
    const startOn = i.startOn ?? today();
    const id = Number(db.prepare('INSERT INTO subscribers (name, start_on) VALUES (?, ?)').run(i.name, startOn).lastInsertRowid);
    db.prepare('INSERT INTO subscriber_plans (subscriber_id, plan_id, from_month) VALUES (?, ?, ?)').run(id, i.planId, startOn.slice(0, 7));
    return { id };
  });
  /** プランの変更は翌月の請求から。同じ月に 2 回変えたら後のものが有効(1 件に上書き)。 */
  const changePlan = (a: Actor, id: number, planId: string) => write(a, () => {
    sub(id); plan(planId);
    const from = addMonths(`${today().slice(0, 7)}-01`, 1).slice(0, 7);
    db.prepare('INSERT INTO subscriber_plans (subscriber_id, plan_id, from_month) VALUES (?, ?, ?) ON CONFLICT (subscriber_id, from_month) DO UPDATE SET plan_id = excluded.plan_id').run(id, planId, from);
    return { planId, effectiveMonth: from };
  });
  /** 月のデータ使用量(MB)。同じ月を送り直したら上書き(加算しない)。 */
  const setData = (a: Actor, id: number, month: string, mb: number) => write(a, () => {
    sub(id);
    if (month > today().slice(0, 7)) throw new AppError('invalid', '先の月の使用量は登録できません');
    if (db.prepare('SELECT 1 FROM invoices WHERE subscriber_id = ? AND month = ?').get(id, month)) throw new AppError('conflict', `${month} は請求済みです`);
    db.prepare('INSERT INTO data_usage (subscriber_id, month, mb) VALUES (?, ?, ?) ON CONFLICT (subscriber_id, month) DO UPDATE SET mb = excluded.mb').run(id, month, mb);
    return { month, mb };
  });
  const addCall = (a: Actor, id: number, i: { startedOn: string; seconds: number }) => write(a, () => {
    sub(id);
    if (db.prepare('SELECT 1 FROM invoices WHERE subscriber_id = ? AND month = ?').get(id, i.startedOn.slice(0, 7))) throw new AppError('conflict', `${i.startedOn.slice(0, 7)} は請求済みです`);
    db.prepare('INSERT INTO calls (subscriber_id, started_on, seconds) VALUES (?, ?, ?)').run(id, i.startedOn, i.seconds);
    return { ok: true };
  });

  /** 月次の請求。契約者ごとに 1 通(同じ月は二重にならない)。月の途中の開始は基本料を日割り。含まれる使用量は日割りしない。 */
  const bill = (a: Actor, month: string) => write(a, () => {
    if (lastDay(month) >= today()) throw new AppError('invalid', `${month} はまだ終わっていません`);
    let created = 0;
    for (const s of db.prepare('SELECT * FROM subscribers WHERE substr(start_on, 1, 7) <= ? AND (end_on IS NULL OR substr(end_on, 1, 7) >= ?) ORDER BY id').all(month, month) as Row[]) {
      if (db.prepare('SELECT 1 FROM invoices WHERE subscriber_id = ? AND month = ?').get(s.id, month)) continue;
      const pid = planFor(s.id, month);
      if (!pid) continue;
      const p = plan(pid);
      const from = s.start_on.slice(0, 7) === month ? s.start_on : `${month}-01`;
      const to = s.end_on && s.end_on.slice(0, 7) === month ? s.end_on : lastDay(month);
      const base = prorate(p.base, from, to, { basis: 'calendar' }).total;
      const mb = (db.prepare('SELECT mb FROM data_usage WHERE subscriber_id = ? AND month = ?').get(s.id, month) as Row | undefined)?.mb ?? 0;
      const data = planCharge(mb, p);
      const dataOverage = data.total - p.base; // 頭打ちは基本料 + 超過に対して
      const calls = (db.prepare("SELECT seconds FROM calls WHERE subscriber_id = ? AND substr(started_on, 1, 7) = ?").all(s.id, month) as Row[]).reduce((sum, c) => sum + tieredCharge(c.seconds, CALL_TIERS, { block: 30 }).charge, 0);
      const { number } = issueNumber(db, { prefix: 'IV', period: 'month', width: 5 }, now());
      db.prepare('INSERT INTO invoices (id, number, subscriber_id, month, plan_id, base, data_overage, calls, total, capped) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(randomUUID(), number, s.id, month, pid, base, dataOverage, calls, base + dataOverage + calls, data.capped ? 1 : 0);
      created++;
    }
    return { month, created };
  });
  const invoice = (id: number, month: string) => {
    const r = db.prepare('SELECT * FROM invoices WHERE subscriber_id = ? AND month = ?').get(id, month) as Row | undefined;
    if (!r) throw new AppError('not_found', '請求が見つかりません');
    return { number: r.number, month, planId: r.plan_id, base: r.base, dataOverage: r.data_overage, calls: r.calls, total: r.total, capped: r.capped === 1 };
  };

  /** プランの提案。直近 N か月(請求済みの月は除く、データの使用量が登録されている月)の使用量で全プランの料金を比べる。 */
  const recommend = (id: number, months = 3) => {
    const s = sub(id);
    const usage = (db.prepare('SELECT month, mb FROM data_usage WHERE subscriber_id = ? ORDER BY month DESC LIMIT ?').all(id, months) as Row[]).reverse();
    if (usage.length === 0) throw new AppError('invalid', '使用量の記録がありません');
    const plans = (db.prepare('SELECT * FROM plans').all() as Row[]).map(toPlan);
    const ranked = recommendPlan(usage.map((u) => u.mb), plans);
    const current = planFor(id, today().slice(0, 7)) ?? planFor(id, usage[usage.length - 1]!.month)!;
    const cur = ranked.find((r) => r.id === current)!;
    const best = ranked[0]!;
    const names = new Map((db.prepare('SELECT id, name FROM plans').all() as Row[]).map((p) => [p.id, p.name]));
    const saving = cur.total - best.total;
    return {
      subscriber: s.name, months: usage.map((u) => u.month), usageMb: usage.map((u) => u.mb), current: cur, ranked,
      advice: saving > 0 ? `直近 ${usage.length} か月の使い方なら「${names.get(best.id)}」が月平均 ${Math.floor(saving / usage.length)} 円お得です。` : `いまの「${names.get(current)}」がいちばんお得です。`,
    };
  };
  return { subscribe, changePlan, setData, addCall, bill, invoice, recommend };
}
