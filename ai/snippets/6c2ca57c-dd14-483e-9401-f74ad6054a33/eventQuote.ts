// 人数や数量で変わる見積り（結婚式・宴会・葬儀・引越し・イベント）: 固定費、1 人あたり、数量×単価の明細を積み上げ、
// 最低保証人数、サービス料、割引、消費税、内金と残金までを計算する。自己完結（外部依存なし）。

export type LineKind = "fixed" | "perPerson" | "perUnit";

export interface QuoteLine {
  name: string;
  kind: LineKind;
  /** 単価（円・税抜）。fixed は金額そのもの */
  unitPrice: number;
  /** perUnit のときの数量 */
  quantity?: number;
  /** 最低保証人数（perPerson のとき。人数がこれ未満でもこの人数分を請求） */
  minPeople?: number;
  /** サービス料の対象にするか（既定 true） */
  serviceChargeable?: boolean;
  /** 非課税の項目（実費・立替など） */
  taxFree?: boolean;
}

export interface QuoteInput {
  people: number;
  lines: readonly QuoteLine[];
  /** サービス料率（0.1 = 10%） */
  serviceChargeRate?: number;
  /** 値引き（円・税抜の小計に対して。サービス料・税の前） */
  discount?: number;
  /** 消費税率（既定 0.1） */
  taxRate?: number;
  /** 内金の割合（0〜1） */
  depositRate?: number;
}

export interface QuoteLineResult {
  name: string;
  amount: number;
  note?: string;
}

export interface Quote {
  lines: QuoteLineResult[];
  subtotal: number;
  discount: number;
  serviceCharge: number;
  taxableAmount: number;
  tax: number;
  taxFreeAmount: number;
  total: number;
  deposit: number;
  balance: number;
}

export class QuoteError extends Error {}

export function buildQuote(input: QuoteInput): Quote {
  if (!Number.isInteger(input.people) || input.people < 0)
    throw new QuoteError("人数は 0 以上の整数");
  const taxRate = input.taxRate ?? 0.1;
  const svc = input.serviceChargeRate ?? 0;
  const discount = input.discount ?? 0;
  if (
    !(taxRate >= 0 && taxRate < 1) ||
    !(svc >= 0 && svc < 1) ||
    !(discount >= 0)
  )
    throw new QuoteError("税率・サービス料率・値引きが不正です");
  const deposit = input.depositRate ?? 0;
  if (!(deposit >= 0 && deposit <= 1))
    throw new QuoteError("内金の割合は 0〜1");
  const results: QuoteLineResult[] = [];
  let taxable = 0;
  let taxFree = 0;
  let svcBase = 0;
  for (const l of input.lines) {
    if (!(l.unitPrice >= 0)) throw new QuoteError(`単価が不正です: ${l.name}`);
    let amount: number;
    let note: string | undefined;
    if (l.kind === "fixed") amount = l.unitPrice;
    else if (l.kind === "perPerson") {
      const billed = Math.max(input.people, l.minPeople ?? 0);
      amount = l.unitPrice * billed;
      if (billed > input.people) note = `最低保証 ${billed} 名`;
    } else {
      if (!(l.quantity !== undefined && l.quantity >= 0))
        throw new QuoteError(`数量が必要です: ${l.name}`);
      amount = l.unitPrice * l.quantity;
    }
    amount = Math.floor(amount);
    results.push(
      note ? { name: l.name, amount, note } : { name: l.name, amount },
    );
    if (l.taxFree) taxFree += amount;
    else taxable += amount;
    if (!l.taxFree && l.serviceChargeable !== false) svcBase += amount;
  }
  const subtotal = taxable + taxFree;
  if (discount > taxable)
    throw new QuoteError("値引きが課税の小計を超えています");
  // 値引きは課税分から引く。サービス料は値引き後の対象額にかける（対象額が値引きで減る分を按分）
  const svcBaseAfter =
    taxable === 0 ? 0 : Math.floor(svcBase * ((taxable - discount) / taxable));
  const serviceCharge = Math.floor(svcBaseAfter * svc);
  const taxableAmount = taxable - discount + serviceCharge;
  const tax = Math.floor(taxableAmount * taxRate);
  const total = taxableAmount + tax + taxFree;
  const dep = Math.floor(total * deposit);
  return {
    lines: results,
    subtotal,
    discount,
    serviceCharge,
    taxableAmount,
    tax,
    taxFreeAmount: taxFree,
    total,
    deposit: dep,
    balance: total - dep,
  };
}

/** 概算の幅: 人数の増減（例: ±10%）での総額の幅を返す。 */
export function quoteRange(
  input: QuoteInput,
  peopleDeltaRatio: number,
): { low: Quote; high: Quote } {
  if (!(peopleDeltaRatio >= 0 && peopleDeltaRatio < 1))
    throw new QuoteError("増減の割合は 0〜1 未満");
  const low = Math.max(0, Math.floor(input.people * (1 - peopleDeltaRatio)));
  const high = Math.ceil(input.people * (1 + peopleDeltaRatio));
  return {
    low: buildQuote({ ...input, people: low }),
    high: buildQuote({ ...input, people: high }),
  };
}
