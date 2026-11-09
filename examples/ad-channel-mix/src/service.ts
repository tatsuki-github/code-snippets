import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, toJstDate } from './lib/jpHolidays';
import { allocate, compareAllocation, fitCurve, type Channel } from './lib/channelMix';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'marketer' };
type Row = Record<string, any>;
export const RECENT_WEEKS = 4; export const DEFAULT_MAX_SHIFT_PCT = 30;
const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };
  const channel = (id: number) => { const r = db.prepare('SELECT * FROM channels WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '媒体が見つかりません'); return r; };
  const stats = (id: number) => db.prepare('SELECT week_start AS weekStart, spend, applications, hires FROM weekly_stats WHERE channel_id = ? ORDER BY week_start').all(id) as Row[];

  const addChannel = (a: Actor, i: { name: string; minBudget?: number; maxBudget?: number }) => write(a, () => {
    adminOnly(a);
    if (i.maxBudget !== undefined && i.maxBudget < (i.minBudget ?? 0)) throw new AppError('invalid', '上限が下限より小さいです');
    try { return { id: Number(db.prepare('INSERT INTO channels (name, min_budget, max_budget) VALUES (?, ?, ?)').run(i.name, i.minBudget ?? 0, i.maxBudget ?? null).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の媒体があります'); throw e; }
  });
  /** 週ごとの実績(同じ週は上書き)。週の開始は月曜日、未来の週は不可、採用が応募を超えるのは不可 */
  const setStats = (a: Actor, channelId: number, i: { weekStart: string; spend: number; applications: number; hires?: number }) => write(a, () => {
    channel(channelId);
    if (dow(i.weekStart) !== 1) throw new AppError('invalid', 'weekStart は月曜日にしてください');
    if (i.weekStart > today()) throw new AppError('invalid', '未来の週です');
    if ((i.hires ?? 0) > i.applications) throw new AppError('invalid', '採用が応募を超えています');
    db.prepare('INSERT INTO weekly_stats (channel_id, week_start, spend, applications, hires) VALUES (?, ?, ?, ?, ?) ON CONFLICT (channel_id, week_start) DO UPDATE SET spend = excluded.spend, applications = excluded.applications, hires = excluded.hires').run(channelId, i.weekStart, i.spend, i.applications, i.hires ?? 0);
    return { weekStart: i.weekStart };
  });
  const curve = (channelId: number) => { const c = channel(channelId); const s = stats(channelId); return { channel: c.name, weeks: s.length, ...fitCurve(s.map((x) => ({ spend: x.spend, conv: x.applications }))) }; };
  /** 直近 N 週の媒体別の実績: 出稿額・応募・採用・応募 1 件あたりの費用(CPA)・採用 1 人あたりの費用 */
  const report = (weeks = 8) => {
    const from = addDays(today(), -weeks * 7);
    return (db.prepare('SELECT * FROM channels WHERE active = 1 ORDER BY id').all() as Row[]).map((c) => {
      const r = db.prepare('SELECT COALESCE(SUM(spend), 0) AS spend, COALESCE(SUM(applications), 0) AS apps, COALESCE(SUM(hires), 0) AS hires, COUNT(*) AS weeks FROM weekly_stats WHERE channel_id = ? AND week_start >= ?').get(c.id, from) as Row;
      return { channelId: c.id, name: c.name, weeks: r.weeks, spend: r.spend, applications: r.apps, hires: r.hires, cpa: r.apps ? Math.round(r.spend / r.apps) : null, costPerHire: r.hires ? Math.round(r.spend / r.hires) : null };
    });
  };
  /**
   * 配分の提案: 週あたりの総予算を、媒体ごとの曲線(履歴から当てはめ)で成果が最大になるように割り振る。
   * 実績の少ない媒体(fallback)は、現状(直近 4 週の平均)から ±maxShiftPct% の範囲に変更を抑える。媒体の下限・上限は必ず守る
   */
  const plan = (a: Actor, i: { weeklyBudget: number; step?: number; maxShiftPct?: number }) => write(a, () => {
    const shift = (i.maxShiftPct ?? DEFAULT_MAX_SHIFT_PCT) / 100;
    const chans = (db.prepare('SELECT * FROM channels WHERE active = 1 ORDER BY id').all() as Row[]).filter((c) => stats(c.id).length > 0);
    if (!chans.length) throw new AppError('invalid', '実績のある媒体がありません');
    const warnings: string[] = []; const current: Record<string, number> = {}; const info: Record<string, { fallback: boolean; beta: number; r2: number | null; weeks: number }> = {};
    const channels: Channel[] = chans.map((c) => {
      const s = stats(c.id); const k = fitCurve(s.map((x) => ({ spend: x.spend, conv: x.applications })));
      const recent = s.slice(-RECENT_WEEKS); const avg = Math.round(recent.reduce((t, x) => t + x.spend, 0) / recent.length);
      current[c.name] = avg; info[c.name] = { fallback: k.fallback, beta: Math.round(k.beta * 1000) / 1000, r2: k.r2, weeks: s.length };
      let min = c.min_budget as number, max = (c.max_budget ?? undefined) as number | undefined;
      if (k.fallback) { min = Math.max(min, Math.floor(avg * (1 - shift))); max = Math.min(max ?? Infinity, Math.ceil(avg * (1 + shift))); warnings.push(`${c.name}: 実績が少ない(${s.length} 週)ため、現状の平均(${avg} 円)から ±${Math.round(shift * 100)}% に抑えました`); if (max < min) max = min; }
      return { id: c.name, curve: k, min, max: max === Infinity ? undefined : max };
    });
    const r = range(() => allocate(channels, i.weeklyBudget, { step: i.step ?? 10_000 }));
    const spent = Object.values(r.allocation).reduce((t, x) => t + x, 0);
    if (spent < i.weeklyBudget) warnings.push(`上限のため ${i.weeklyBudget - spent} 円を配れませんでした`);
    const cmp = compareAllocation(channels, current, r.allocation);
    const result = { weeklyBudget: i.weeklyBudget, allocation: r.allocation, expectedApplications: r.expectedConv, marginalCpa: r.marginalCpa, changes: cmp.changes, currentApplications: cmp.currentConv, upliftPct: cmp.upliftPct, channels: info, warnings };
    const id = Number(db.prepare('INSERT INTO plans (weekly_budget, created_at, created_by, result_json) VALUES (?, ?, ?, ?)').run(i.weeklyBudget, now().toISOString(), a.userId, JSON.stringify(result)).lastInsertRowid);
    return { id, ...result };
  });
  const getPlan = (id: number) => { const p = db.prepare('SELECT * FROM plans WHERE id = ?').get(id) as Row | undefined; if (!p) throw new AppError('not_found', '提案が見つかりません'); return { id, createdAt: p.created_at, ...JSON.parse(p.result_json) }; };
  return { addChannel, setStats, curve, report, plan, getPlan };
}
