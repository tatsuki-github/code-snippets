/**
 * 温室効果ガス（GHG）の排出量の算定（企業の Scope 1・2・3、日本の温対法の燃料の算定式）。
 * - convertUnit: 同じ種類の単位の換算（エネルギー kWh・MWh・GJ、体積 L・kL・m3、質量 kg・t）。種類の違う換算は例外
 * - activityEmission: 活動量 × 排出係数（kg-CO2e/単位）。活動量の単位が係数の単位と違うときは換算する
 * - fuelEmissionKg: 燃料の使用量 × 単位発熱量（GJ/単位）× 炭素排出係数（tC/GJ）× 44/12（温対法の算定式。結果は kg-CO2）
 * - scope2: 購入した電気。ロケーション基準（電力系統の平均の係数）とマーケット基準（契約した電力会社の係数・非化石証書などで減らした分）の両方を返す
 * - rollup: 排出量の明細を スコープ・カテゴリ・月・年 ごとに集計
 * - intensity: 原単位（排出量 ÷ 売上・床面積・生産量など）
 * - targetProgress: 基準年から目標年までの削減目標に対する進み具合（直線の道筋に対して、いまの削減率が追いついているか）
 * - coverage: 期間（月）ごとの入力の漏れ（スコープ・活動ごとに、データが無い月）
 * 重さは kg-CO2e。係数・発熱量は年度・事業者で変わるので、呼び出し側が出典つきで渡す。
 */
const ENERGY: Record<string, number> = { kwh: 1, mwh: 1000, gj: 1000 / 3.6 }; // kWh に換算（1 GJ = 277.78 kWh）
const VOLUME: Record<string, number> = { l: 1, kl: 1000, m3: 1000 }; // L に換算（1 m3 = 1000 L）
const MASS: Record<string, number> = { kg: 1, t: 1000 };
const FAMILIES = [ENERGY, VOLUME, MASS];
const round = (x: number) => Math.round(x * 1000) / 1000;

export function convertUnit(amount: number, from: string, to: string): number {
  if (!Number.isFinite(amount)) throw new RangeError('amount must be finite');
  const f = from.trim().toLowerCase(), t = to.trim().toLowerCase();
  if (f === t) return amount;
  const fam = FAMILIES.find((x) => f in x && t in x);
  if (!fam) throw new RangeError(`cannot convert ${from} to ${to}`);
  return (amount * fam[f]!) / fam[t]!;
}
export type Factor = { /** 係数の単位（例 kWh、L、kg）。 */ unit: string; /** 1 単位あたりの kg-CO2e。 */ kgPerUnit: number };
export function activityEmission(amount: number, unit: string, factor: Factor): number {
  if (!(amount >= 0) || !Number.isFinite(amount)) throw new RangeError('amount must be a non-negative number');
  if (!(factor.kgPerUnit >= 0) || !Number.isFinite(factor.kgPerUnit)) throw new RangeError('factor must be a non-negative number');
  return round(convertUnit(amount, unit, factor.unit) * factor.kgPerUnit);
}

export function fuelEmissionKg(amount: number, f: { heatGJPerUnit: number; carbonTPerGJ: number }): number {
  for (const [k, v] of Object.entries({ amount, ...f })) if (!(v >= 0) || !Number.isFinite(v)) throw new RangeError(`${k} must be a non-negative number`);
  return round(amount * f.heatGJPerUnit * f.carbonTPerGJ * (44 / 12) * 1000);
}

export function scope2(i: { kWh: number; locationKgPerKWh: number; marketKgPerKWh?: number; /** 非化石証書・再エネ電力などで「ゼロ排出」とみなす電力量。 */ certificateKWh?: number }): { locationKg: number; marketKg: number; marketRemainingKWh: number } {
  if (!(i.kWh >= 0) || !(i.locationKgPerKWh >= 0)) throw new RangeError('kWh and factor must be non-negative');
  const cert = i.certificateKWh ?? 0;
  if (!(cert >= 0) || cert > i.kWh) throw new RangeError('certificateKWh must be between 0 and kWh');
  const market = i.marketKgPerKWh ?? i.locationKgPerKWh;
  if (!(market >= 0)) throw new RangeError('market factor must be non-negative');
  return { locationKg: round(i.kWh * i.locationKgPerKWh), marketKg: round((i.kWh - cert) * market), marketRemainingKWh: i.kWh - cert };
}

export type Entry = { /** 'YYYY-MM'。 */ period: string; scope: 1 | 2 | 3; /** Scope 3 のカテゴリ（1〜15 など）や活動名。 */ category?: string; kg: number };
export function rollup(entries: readonly Entry[], by: 'scope' | 'category' | 'month' | 'year'): { key: string; kg: number; share: number }[] {
  const m = new Map<string, number>(); let total = 0;
  for (const e of entries) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(e.period)) throw new RangeError(`invalid period: ${e.period}`);
    if (![1, 2, 3].includes(e.scope) || !(e.kg >= 0) || !Number.isFinite(e.kg)) throw new RangeError('invalid entry');
    const key = by === 'scope' ? `Scope ${e.scope}` : by === 'category' ? `Scope ${e.scope}${e.category ? ` / ${e.category}` : ''}` : by === 'month' ? e.period : e.period.slice(0, 4);
    m.set(key, (m.get(key) ?? 0) + e.kg); total += e.kg;
  }
  const byKey = (a: [string, number], b: [string, number]) => (a[0] < b[0] ? -1 : 1);
  return [...m].sort(by === 'category' ? (a, b) => b[1] - a[1] || byKey(a, b) : byKey).map(([key, kg]) => ({ key, kg: round(kg), share: total ? Math.round((kg / total) * 10000) / 10000 : 0 }));
}
export function intensity(kg: number, denominator: number): number | null {
  if (!(kg >= 0)) throw new RangeError('kg must be non-negative');
  return denominator > 0 ? Math.round((kg / denominator) * 10000) / 10000 : null;
}
export function targetProgress(p: { baseKg: number; currentKg: number; targetReductionPct: number; baseYear: number; targetYear: number; currentYear: number }): { reductionPct: number; requiredPct: number; onTrack: boolean; gapPct: number } {
  if (!(p.baseKg > 0) || !(p.currentKg >= 0)) throw new RangeError('baseKg must be positive and currentKg non-negative');
  if (!(p.targetReductionPct > 0 && p.targetReductionPct <= 100) || !(p.targetYear > p.baseYear) || p.currentYear < p.baseYear) throw new RangeError('invalid target');
  const reduction = ((p.baseKg - p.currentKg) / p.baseKg) * 100;
  const frac = Math.min(1, (p.currentYear - p.baseYear) / (p.targetYear - p.baseYear));
  const required = p.targetReductionPct * frac;
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return { reductionPct: r1(reduction), requiredPct: r1(required), onTrack: reduction >= required - 1e-9, gapPct: r1(reduction - required) };
}
/** 期間（'YYYY-MM' の一覧）のうち、スコープ（と活動）ごとにデータが無い月。 */
export function coverage(entries: readonly (Entry & { activity?: string })[], periods: readonly string[], keyOf: (e: Entry & { activity?: string }) => string = (e) => `Scope ${e.scope}${e.activity ? ` / ${e.activity}` : ''}`): Record<string, string[]> {
  const have = new Map<string, Set<string>>();
  for (const e of entries) { const k = keyOf(e); (have.get(k) ?? have.set(k, new Set()).get(k)!).add(e.period); }
  const out: Record<string, string[]> = {};
  for (const [k, set] of have) { const miss = periods.filter((p) => !set.has(p)); if (miss.length) out[k] = miss; }
  return out;
}
