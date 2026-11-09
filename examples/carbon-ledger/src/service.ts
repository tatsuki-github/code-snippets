import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { toJstDate } from './lib/jpHolidays';
import { activityEmission, convertUnit, coverage, fuelEmissionKg, intensity, rollup, scope2, targetProgress, type Entry } from './lib/emissions';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'staff' };
type Row = Record<string, any>;
/** 購入電力の係数のコード: electricity = ロケーション基準(電力系統の平均)、electricity_market = マーケット基準(契約した電力会社) */
export const ELECTRICITY = 'electricity'; export const ELECTRICITY_MARKET = 'electricity_market';

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const unique = <T>(fn: () => T, msg: string) => { try { return fn(); } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', msg); throw e; } };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };
  const checkPeriod = (p: string) => { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(p)) throw new AppError('invalid', 'period は YYYY-MM で指定してください'); };
  const locked = (year: number) => db.prepare('SELECT 1 FROM year_locks WHERE year = ?').get(year) !== undefined;
  const factorFor = (code: string, period: string): Row | undefined => db.prepare('SELECT * FROM factors WHERE code = ? AND valid_from <= ? ORDER BY valid_from DESC LIMIT 1').get(code, period) as Row | undefined;

  const addSite = (a: Actor, name: string) => write(a, () => { adminOnly(a); return unique(() => ({ id: Number(db.prepare('INSERT INTO sites (name) VALUES (?)').run(name).lastInsertRowid) }), '同じ名前の拠点があります'); });
  const addFactor = (a: Actor, i: { code: string; unit: string; validFrom: string; source: string; kgPerUnit?: number; heatGJPerUnit?: number; carbonTPerGJ?: number }) => write(a, () => {
    adminOnly(a); checkPeriod(i.validFrom);
    const fuel = i.heatGJPerUnit !== undefined || i.carbonTPerGJ !== undefined;
    if (fuel ? (i.heatGJPerUnit === undefined || i.carbonTPerGJ === undefined || i.kgPerUnit !== undefined) : i.kgPerUnit === undefined) throw new AppError('invalid', '係数は kgPerUnit か、燃料の heatGJPerUnit と carbonTPerGJ のどちらか一方を指定してください');
    return unique(() => ({ id: Number(db.prepare('INSERT INTO factors (code, kind, unit, kg_per_unit, heat_gj_per_unit, carbon_t_per_gj, valid_from, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(i.code, fuel ? 'fuel' : 'standard', i.unit, i.kgPerUnit ?? null, i.heatGJPerUnit ?? null, i.carbonTPerGJ ?? null, i.validFrom, i.source).lastInsertRowid) }), '同じコード・有効開始月の係数があります');
  });

  /** 活動量の登録。その月に有効な係数で排出量を計算して控える。購入電力はロケーション基準とマーケット基準(証書の分を除く)の両方 */
  const addActivity = (a: Actor, i: { siteId: number; period: string; scope: 1 | 2 | 3; category?: string; code: string; amount: number; unit: string; certificateKwh?: number; evidence?: string }) => write(a, () => {
    checkPeriod(i.period);
    if (!db.prepare('SELECT 1 FROM sites WHERE id = ?').get(i.siteId)) throw new AppError('not_found', '拠点が見つかりません');
    if (locked(Number(i.period.slice(0, 4)))) throw new AppError('conflict', `${i.period.slice(0, 4)} 年度は締めたため登録できません`);
    if (i.period > toJstDate(now()).slice(0, 7)) throw new AppError('invalid', '先の月は登録できません');
    const f = factorFor(i.code, i.period);
    if (!f) throw new AppError('invalid', `${i.period} に有効な係数がありません(${i.code})`);
    let kg: number, marketKg: number | null = null, marketFactor: Row | undefined;
    kg = range(() => {
      if (f.kind === 'fuel') return fuelEmissionKg(convertUnit(i.amount, i.unit, f.unit), { heatGJPerUnit: f.heat_gj_per_unit, carbonTPerGJ: f.carbon_t_per_gj });
      if (i.code === ELECTRICITY) {
        marketFactor = factorFor(ELECTRICITY_MARKET, i.period);
        const kWh = convertUnit(i.amount, i.unit, 'kWh');
        const r = scope2({ kWh, locationKgPerKWh: convertUnit(1, 'kWh', f.unit) * f.kg_per_unit, marketKgPerKWh: marketFactor ? marketFactor.kg_per_unit : undefined, certificateKWh: i.certificateKwh });
        marketKg = r.marketKg; return r.locationKg;
      }
      return activityEmission(i.amount, i.unit, { unit: f.unit, kgPerUnit: f.kg_per_unit });
    });
    if (i.code === ELECTRICITY && i.scope !== 2) throw new AppError('invalid', '購入電力は Scope 2 です');
    return unique(() => ({ id: Number(db.prepare('INSERT INTO activities (site_id, period, scope, category, code, amount, unit, certificate_kwh, kg, market_kg, factor_id, market_factor_id, evidence, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(i.siteId, i.period, i.scope, i.category ?? null, i.code, i.amount, i.unit, i.certificateKwh ?? null, kg, marketKg, f.id, marketFactor?.id ?? null, i.evidence ?? null, a.userId).lastInsertRowid), kg, marketKg, factor: { code: f.code, validFrom: f.valid_from, source: f.source } }), '同じ拠点・月・活動はすでに登録されています');
  });
  const lockYear = (a: Actor, year: number) => write(a, () => { adminOnly(a); if (year >= Number(toJstDate(now()).slice(0, 4))) throw new AppError('invalid', '当年以降は締められません'); return unique(() => { db.prepare('INSERT INTO year_locks (year, locked_at) VALUES (?, ?)').run(year, now().toISOString()); return { year, locked: true }; }, 'すでに締めています'); });
  const setMetrics = (a: Actor, year: number, i: { revenueYen?: number; floorAreaM2?: number }) => write(a, () => { adminOnly(a); db.prepare('INSERT INTO year_metrics (year, revenue_yen, floor_area_m2) VALUES (?, ?, ?) ON CONFLICT (year) DO UPDATE SET revenue_yen = excluded.revenue_yen, floor_area_m2 = excluded.floor_area_m2').run(year, i.revenueYen ?? null, i.floorAreaM2 ?? null); return { year }; });
  const setTarget = (a: Actor, i: { baseYear: number; baseKg: number; targetYear: number; reductionPct: number }) => write(a, () => {
    adminOnly(a); range(() => targetProgress({ baseKg: i.baseKg, currentKg: i.baseKg, targetReductionPct: i.reductionPct, baseYear: i.baseYear, targetYear: i.targetYear, currentYear: i.baseYear }));
    db.prepare('INSERT INTO targets (id, base_year, base_kg, target_year, reduction_pct) VALUES (1, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET base_year = excluded.base_year, base_kg = excluded.base_kg, target_year = excluded.target_year, reduction_pct = excluded.reduction_pct').run(i.baseYear, i.baseKg, i.targetYear, i.reductionPct);
    return i;
  });

  /** 年度の報告: スコープ別・月別・カテゴリ別、Scope 2 の二つの基準、原単位、削減目標に対する進み、入力の漏れ(当年は先月まで) */
  const report = (year: number) => {
    const rows = db.prepare("SELECT * FROM activities WHERE period LIKE ? ORDER BY period, id").all(`${year}-%`) as Row[];
    const entries = rows.map((r): Entry & { activity: string } => ({ period: r.period, scope: r.scope, category: r.category ?? r.code, kg: r.kg, activity: `${r.site_id}:${r.code}` }));
    const total = Math.round(entries.reduce((s, e) => s + e.kg, 0) * 1000) / 1000;
    const elec = rows.filter((r) => r.code === ELECTRICITY);
    const today = toJstDate(now()); const lastMonth = Number(today.slice(0, 4)) === year ? Number(today.slice(5, 7)) - 1 : Number(today.slice(0, 4)) > year ? 12 : 0;
    const periods = Array.from({ length: lastMonth }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
    const m = db.prepare('SELECT * FROM year_metrics WHERE year = ?').get(year) as Row | undefined;
    const t = db.prepare('SELECT * FROM targets WHERE id = 1').get() as Row | undefined;
    return {
      year, locked: locked(year), totalKg: total, byScope: rollup(entries, 'scope'), byMonth: rollup(entries, 'month'), byCategory: rollup(entries, 'category'),
      scope2: { locationKg: Math.round(elec.reduce((s, r) => s + r.kg, 0) * 1000) / 1000, marketKg: Math.round(elec.reduce((s, r) => s + (r.market_kg ?? r.kg), 0) * 1000) / 1000 },
      intensity: m ? { perRevenueMillionYen: m.revenue_yen ? intensity(total, m.revenue_yen / 1_000_000) : null, perM2: m.floor_area_m2 ? intensity(total, m.floor_area_m2) : null } : null,
      target: t && total > 0 ? range(() => targetProgress({ baseKg: t.base_kg, currentKg: total, targetReductionPct: t.reduction_pct, baseYear: t.base_year, targetYear: t.target_year, currentYear: year })) : null,
      missing: coverage(entries, periods),
    };
  };
  const reportCsv = (year: number) => stringifyCsv([['年度', 'キー', '排出量(kg-CO2e)', '割合'], ...report(year).byCategory.map((x) => [year, x.key, x.kg, x.share])], { bom: true, guardFormulas: true });
  return { addSite, addFactor, addActivity, lockYear, setMetrics, setTarget, report, reportCsv };
}
