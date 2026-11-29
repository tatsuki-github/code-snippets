/**
 * 検査値の基準範囲による判定（血液検査・水質・品質検査・センサー）。値を基準範囲と比べて、正常・低値・高値・要注意（パニック値）に分け、
 * 年齢・性別などで基準範囲を選ぶ。境界ちょうどは正常。単位が違う値は混ぜない。外部ライブラリ不要。
 * 基準範囲の値は検査機関・施設ごとに異なるので、使う側が管理して渡す（この部品は数値を持たない）。
 */
export type Range = { low?: number; high?: number; criticalLow?: number; criticalHigh?: number };
export type Flag = 'normal' | 'low' | 'high' | 'critical-low' | 'critical-high';
export class RangeError2 extends Error {}

export function flagValue(value: number, r: Range): Flag {
  if (!Number.isFinite(value)) throw new RangeError2('値が数値ではありません');
  if (r.low !== undefined && r.high !== undefined && r.low > r.high) throw new RangeError2('low が high より大きい範囲です');
  if (r.criticalLow !== undefined && value <= r.criticalLow) return 'critical-low'; // パニック値は境界を含む
  if (r.criticalHigh !== undefined && value >= r.criticalHigh) return 'critical-high';
  if (r.low !== undefined && value < r.low) return 'low';
  if (r.high !== undefined && value > r.high) return 'high';
  return 'normal';
}
/** 基準範囲からのずれ（範囲外の分。正常なら 0）と、範囲に対する割合（高値は +、低値は −） */
export function deviation(value: number, r: Range): { amount: number; ratio: number | null } {
  if (r.high !== undefined && value > r.high) return { amount: value - r.high, ratio: r.high === 0 ? null : (value - r.high) / Math.abs(r.high) };
  if (r.low !== undefined && value < r.low) return { amount: value - r.low, ratio: r.low === 0 ? null : (value - r.low) / Math.abs(r.low) };
  return { amount: 0, ratio: 0 };
}

export type RangeRule = { range: Range; sex?: 'M' | 'F'; minAge?: number; maxAge?: number; unit?: string };
/** 条件（性別・年齢）に当たる最初の範囲を選ぶ。条件の多い（具体的な）ものを優先し、当たるものが無ければ null */
export function pickRange(rules: RangeRule[], who: { sex?: 'M' | 'F'; age?: number }, unit?: string): RangeRule | null {
  const ok = (r: RangeRule) =>
    (r.sex === undefined || r.sex === who.sex) &&
    (r.minAge === undefined || (who.age !== undefined && who.age >= r.minAge)) &&
    (r.maxAge === undefined || (who.age !== undefined && who.age <= r.maxAge)) &&
    (unit === undefined || r.unit === undefined || r.unit === unit);
  const specificity = (r: RangeRule) => Number(r.sex !== undefined) + Number(r.minAge !== undefined) + Number(r.maxAge !== undefined);
  return rules.filter(ok).sort((a, b) => specificity(b) - specificity(a))[0] ?? null;
}
/** 結果の要約: 異常（正常以外）の件数と、要注意の項目 */
export function summarizeFlags(results: { name: string; flag: Flag }[]) {
  return { abnormal: results.filter((r) => r.flag !== 'normal').length, critical: results.filter((r) => r.flag.startsWith('critical')).map((r) => r.name) };
}
