// 医療費の窓口負担: 診療報酬の点数（1 点 = 10 円）から総医療費を出し、負担割合（3 割・2 割・1 割）をかけて
// 10 円未満を四捨五入した窓口負担額を求める。高額療養費の自己負担限度額（区分ごとの定額 + 総医療費が基準を超えた分の 1% など）で、
// 月の窓口負担を頭打ちにする。区分の数値は毎年改定されうるため引数で渡す。自己完結（外部依存なし）。

export class MedicalCopayError extends Error {}

/** 診療報酬の点数 → 総医療費（円）。1 点 = 10 円 */
export function totalMedicalCost(points: number): number {
  if (!Number.isFinite(points) || points < 0)
    throw new MedicalCopayError("点数は 0 以上の数値");
  return Math.round(points * 10);
}

/** 窓口負担額: 総医療費 × 負担割合、10 円未満は四捨五入（療養の給付の一部負担金の端数処理） */
export function copay(
  points: number,
  ratePercent: 10 | 20 | 30 | number,
): number {
  if (!(ratePercent >= 0 && ratePercent <= 100))
    throw new MedicalCopayError("負担割合は 0〜100（%）");
  const total = totalMedicalCost(points);
  return Math.round((total * ratePercent) / 100 / 10) * 10;
}

export interface HighCostTier {
  /** 区分の名前（"区分ウ（一般）" など） */
  label: string;
  /** 自己負担限度額の定額部分（円） */
  base: number;
  /** 総医療費がこの額を超えた部分にかける率の対象の基準（円）。なければ定額のみ */
  threshold?: number;
  /** 基準を超えた部分にかける率（0.01 = 1%） */
  excessRate?: number;
  /** 多数回該当（直近 12 か月で 4 回目以降）の限度額（円） */
  repeatedLimit?: number;
}

export interface HighCostResult {
  /** 実際に窓口で払う（払った）自己負担（限度額で頭打ち後） */
  payable: number;
  /** 限度額を超えて払い戻される（または現物給付で請求されない）額 */
  refunded: number;
  /** 適用した限度額 */
  limit: number;
}

/** 月の自己負担を高額療養費の限度額で頭打ちにする。窓口負担の月合計（保険適用分）と総医療費（月合計）を渡す。 */
export function applyHighCostLimit(
  monthlyCopay: number,
  monthlyTotalCost: number,
  tier: HighCostTier,
  opts: { repeated?: boolean } = {},
): HighCostResult {
  if (!(monthlyCopay >= 0) || !(monthlyTotalCost >= 0))
    throw new MedicalCopayError("金額は 0 以上");
  let limit = tier.base;
  if (
    tier.threshold !== undefined &&
    tier.excessRate !== undefined &&
    monthlyTotalCost > tier.threshold
  ) {
    limit += Math.floor((monthlyTotalCost - tier.threshold) * tier.excessRate);
  }
  if (opts.repeated && tier.repeatedLimit !== undefined)
    limit = Math.min(limit, tier.repeatedLimit);
  const payable = Math.min(monthlyCopay, limit);
  return { payable, refunded: monthlyCopay - payable, limit };
}
