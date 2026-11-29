// 保育料の計算: 世帯の市町村民税所得割額から階層を決め、階層ごとの保育料の表（子どもの年齢区分別）を引き、
// 同一世帯の兄弟の数（第 2 子は半額・第 3 子以降は無料など）で軽減し、延長保育料と月の途中の入退園の日割りを加える。
// 階層の境界・保育料・軽減率は自治体の条例で決まるため、すべて引数で渡す。自己完結（外部依存なし）。

export interface FeeTier {
  /** 階層の名前（"第 3 階層" など） */
  label: string;
  /** 市町村民税所得割額の上限（円・以下）。最後の階層は Infinity */
  upToIncomeTax: number;
  /** 年齢区分ごとの月額保育料（円）: "under3"（3 歳未満）・"over3"（3 歳以上） */
  monthly: { under3: number; over3: number };
}

export interface SiblingRule {
  /** 第 n 子（1 始まり）に掛ける率。1 = そのまま、0.5 = 半額、0 = 無料。表にない n は最後の値 */
  rates: readonly number[];
}

export interface Child {
  name: string;
  /** 年齢区分 */
  ageGroup: "under3" | "over3";
  /** 同一世帯の子どもの何番目か（年長から数える。1 始まり）。省略時は並び順 */
  order?: number;
  /** 月の途中の入園・退園: 通園する日数 / その月の開所日数（省略は満額） */
  attendDays?: number;
  openDays?: number;
  /** 延長保育の利用時間（30 分単位の回数）と 1 回の料金 */
  extensionUnits?: number;
}

export interface NurseryInput {
  /** 世帯の市町村民税所得割額（円） */
  householdIncomeTax: number;
  tiers: readonly FeeTier[];
  siblingRule: SiblingRule;
  children: readonly Child[];
  /** 延長保育 1 単位（30 分など）の料金（円） */
  extensionUnitFee?: number;
}

export interface ChildFee {
  name: string;
  tier: string;
  base: number;
  siblingRate: number;
  afterSibling: number;
  prorated: number;
  extension: number;
  total: number;
}

export class NurseryFeeError extends Error {}

export function nurseryFees(input: NurseryInput): {
  tier: string;
  children: ChildFee[];
  total: number;
} {
  if (!(input.householdIncomeTax >= 0))
    throw new NurseryFeeError("所得割額は 0 以上");
  if (
    input.tiers.length === 0 ||
    input.tiers[input.tiers.length - 1]!.upToIncomeTax !== Infinity
  )
    throw new NurseryFeeError("tiers の最後の upToIncomeTax は Infinity");
  for (let i = 1; i < input.tiers.length; i++)
    if (!(input.tiers[i]!.upToIncomeTax > input.tiers[i - 1]!.upToIncomeTax))
      throw new NurseryFeeError("tiers は昇順");
  if (
    input.siblingRule.rates.length === 0 ||
    input.siblingRule.rates.some((r) => !(r >= 0 && r <= 1))
  )
    throw new NurseryFeeError("siblingRule.rates は 0〜1 を 1 つ以上");
  const tier = input.tiers.find(
    (t) => input.householdIncomeTax <= t.upToIncomeTax,
  )!;
  const extFee = input.extensionUnitFee ?? 0;
  const out: ChildFee[] = input.children.map((c, i) => {
    const order = c.order ?? i + 1;
    if (!Number.isInteger(order) || order < 1)
      throw new NurseryFeeError(`order が不正です: ${c.name}`);
    const rate =
      input.siblingRule.rates[
        Math.min(order, input.siblingRule.rates.length) - 1
      ]!;
    const base = tier.monthly[c.ageGroup];
    const afterSibling = Math.floor(base * rate);
    let prorated = afterSibling;
    if (c.attendDays !== undefined || c.openDays !== undefined) {
      const a = c.attendDays ?? 0;
      const o = c.openDays ?? 0;
      if (!(o > 0) || !(a >= 0 && a <= o))
        throw new NurseryFeeError(`通園日数・開所日数が不正です: ${c.name}`);
      prorated = Math.floor((afterSibling * a) / o);
    }
    const extension = (c.extensionUnits ?? 0) * extFee;
    return {
      name: c.name,
      tier: tier.label,
      base,
      siblingRate: rate,
      afterSibling,
      prorated,
      extension,
      total: prorated + extension,
    };
  });
  return {
    tier: tier.label,
    children: out,
    total: out.reduce((s, c) => s + c.total, 0),
  };
}
