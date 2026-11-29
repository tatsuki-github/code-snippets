// 賃貸の敷金精算: 原状回復の費用のうち借主が負担する額を、経過年数に応じた価値の減少（定額法・最終 1 円）で出し、
// 敷金から未払い家賃・負担額を引いた返還額（不足なら追加請求）を求める。自己完結（外部依存なし）。
// 耐用年数・負担区分は国土交通省の「原状回復をめぐるトラブルとガイドライン」の考え方を、呼び出し側が表にして渡す。

export type Liability = "tenant" | "owner" | "shared";

export interface RepairItem {
  name: string;
  /** 補修・交換の費用（円・税込） */
  cost: number;
  /** 負担区分: tenant=借主の故意・過失など、owner=通常損耗・経年劣化、shared=割合で按分 */
  liability: Liability;
  /** shared のときの借主の負担割合（0〜1） */
  tenantShare?: number;
  /** 設備・内装の耐用年数（年）。省略すると経過年数による減額をしない（床の傷など建物本体の部分） */
  usefulLifeYears?: number;
}

export interface SettlementInput {
  /** 預かっている敷金（円） */
  deposit: number;
  /** 入居期間（月）。経過年数 = 月数 / 12 */
  tenancyMonths: number;
  items: readonly RepairItem[];
  /** 未払いの家賃・共益費など（円） */
  unpaidRent?: number;
}

export interface ItemResult {
  name: string;
  cost: number;
  /** 経過年数を考慮した、負担の対象となる価値の割合（0〜1。最終的に 1 円は残る） */
  valueRatio: number;
  tenantBurden: number;
  ownerBurden: number;
}

export interface Settlement {
  items: ItemResult[];
  repairTenantTotal: number;
  unpaidRent: number;
  /** 敷金 − 借主負担 − 未払い。正なら返還、負なら追加の請求 */
  refund: number;
  /** refund が負のときの請求額（正の数）。それ以外は 0 */
  additionalCharge: number;
}

export class SettlementError extends Error {}

const yen = (n: number): number => Math.round(n);

/** 経過年数に応じた価値の割合。最終年でも 1 円（費用の 1/cost）は残る。 */
export function valueRatio(
  elapsedYears: number,
  usefulLifeYears: number | undefined,
  cost: number,
): number {
  if (usefulLifeYears === undefined) return 1;
  if (!(usefulLifeYears > 0))
    throw new SettlementError("usefulLifeYears は正の数にしてください");
  const floor = cost > 0 ? Math.min(1, 1 / cost) : 0;
  return Math.max(floor, 1 - elapsedYears / usefulLifeYears);
}

export function settleDeposit(input: SettlementInput): Settlement {
  const { deposit, tenancyMonths, items } = input;
  const unpaid = input.unpaidRent ?? 0;
  if (!(deposit >= 0) || !(unpaid >= 0))
    throw new SettlementError("敷金・未払い額は 0 以上にしてください");
  if (!(tenancyMonths >= 0))
    throw new SettlementError("入居期間は 0 以上にしてください");
  const years = tenancyMonths / 12;
  const results: ItemResult[] = items.map((it) => {
    if (!(it.cost >= 0)) throw new SettlementError(`費用が負です: ${it.name}`);
    let share: number;
    if (it.liability === "tenant") share = 1;
    else if (it.liability === "owner") share = 0;
    else {
      if (
        it.tenantShare === undefined ||
        !(it.tenantShare >= 0 && it.tenantShare <= 1)
      )
        throw new SettlementError(
          `shared には 0〜1 の tenantShare が必要です: ${it.name}`,
        );
      share = it.tenantShare;
    }
    const ratio = valueRatio(years, it.usefulLifeYears, it.cost);
    const tenant = yen(it.cost * ratio * share);
    return {
      name: it.name,
      cost: it.cost,
      valueRatio: ratio,
      tenantBurden: tenant,
      ownerBurden: it.cost - tenant,
    };
  });
  const repairTenantTotal = results.reduce((s, r) => s + r.tenantBurden, 0);
  const refund = deposit - repairTenantTotal - unpaid;
  return {
    items: results,
    repairTenantTotal,
    unpaidRent: unpaid,
    refund,
    additionalCharge: refund < 0 ? -refund : 0,
  };
}
