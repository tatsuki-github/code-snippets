// 歩合給・インセンティブの計算: 売上に対する段階の率（超過分だけ高い率にする累進方式 / 全額を該当の率にする方式）、
// 目標達成率でのボーナス、上限、返品・解約による戻し（クローバック）。自己完結（外部依存なし）。

export interface CommissionTier {
  /** この売上以上の部分（または全額）に適用 */
  from: number;
  /** 率（0.05 = 5%） */
  rate: number;
}

export interface CommissionPlan {
  /** 'marginal' = 超過分だけ高い率（累進）、'whole' = 到達した段階の率を売上全額にかける */
  method: "marginal" | "whole";
  /** from の昇順。最初の from は 0 */
  tiers: readonly CommissionTier[];
  /** 目標達成率ごとのボーナス（円）。達成率の高い順に最初に当てはまるものを 1 つ */
  bonuses?: readonly { attainment: number; amount: number }[];
  /** 売上の目標（ボーナス判定用） */
  target?: number;
  /** 歩合の上限（ボーナスを除く・円） */
  cap?: number;
  /** 保証の最低額（円）。計算結果がこれ未満ならこの額 */
  floor?: number;
}

export interface CommissionResult {
  /** 歩合（段階の計算・上限適用後） */
  commission: number;
  bonus: number;
  /** 保証額で引き上げた場合の差額 */
  floorTopUp: number;
  total: number;
  attainment: number | null;
  /** 上限で切った額 */
  capped: number;
}

export class CommissionError extends Error {}

function validate(plan: CommissionPlan): void {
  if (plan.tiers.length === 0 || plan.tiers[0]!.from !== 0)
    throw new CommissionError("tiers は from=0 から始めてください");
  for (let i = 0; i < plan.tiers.length; i++) {
    const t = plan.tiers[i]!;
    if (!(t.rate >= 0)) throw new CommissionError("rate は 0 以上");
    if (i > 0 && !(t.from > plan.tiers[i - 1]!.from))
      throw new CommissionError("tiers の from は昇順で重複なし");
  }
  if (plan.target !== undefined && !(plan.target > 0))
    throw new CommissionError("target は正の数");
}

export function calcCommission(
  sales: number,
  plan: CommissionPlan,
): CommissionResult {
  validate(plan);
  if (!Number.isFinite(sales))
    throw new CommissionError("売上が数値ではありません");
  const s = Math.max(0, sales); // マイナスの売上（返品超過）は 0 として扱う
  let raw = 0;
  if (plan.method === "whole") {
    const tier = [...plan.tiers].reverse().find((t) => s >= t.from)!;
    raw = s * tier.rate;
  } else {
    for (let i = 0; i < plan.tiers.length; i++) {
      const t = plan.tiers[i]!;
      const upper = plan.tiers[i + 1]?.from ?? Infinity;
      if (s > t.from) raw += (Math.min(s, upper) - t.from) * t.rate;
    }
  }
  let commission = Math.floor(raw);
  let capped = 0;
  if (plan.cap !== undefined && commission > plan.cap) {
    capped = commission - plan.cap;
    commission = plan.cap;
  }
  const attainment = plan.target !== undefined ? s / plan.target : null;
  let bonus = 0;
  if (attainment !== null && plan.bonuses) {
    const hit = [...plan.bonuses]
      .sort((a, b) => b.attainment - a.attainment)
      .find((b) => attainment >= b.attainment);
    bonus = hit?.amount ?? 0;
  }
  let total = commission + bonus;
  let floorTopUp = 0;
  if (plan.floor !== undefined && total < plan.floor) {
    floorTopUp = plan.floor - total;
    total = plan.floor;
  }
  return { commission, bonus, floorTopUp, total, attainment, capped };
}

/** 返品・解約による戻し: 戻す売上に、支払った歩合と同じ実効率をかけた額（円未満切り上げ）を、次回の支払いから引く額として返す。 */
export function clawback(
  paid: CommissionResult,
  salesAtPayment: number,
  returnedSales: number,
): number {
  if (
    !(salesAtPayment > 0) ||
    !(returnedSales >= 0) ||
    returnedSales > salesAtPayment
  )
    throw new CommissionError("売上と戻しの金額が不正です");
  return Math.ceil((paid.commission * returnedSales) / salesAtPayment);
}
