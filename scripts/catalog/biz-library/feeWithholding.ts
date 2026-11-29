// 報酬・料金等の源泉徴収（原稿料・デザイン料・講演料・士業の報酬など）: 復興特別所得税を含む 10.21%、
// 1 回の支払いが 100 万円を超える部分は 20.42%。請求書で消費税を区分していれば税抜の金額が対象。自己完結。
// 税率・しきい値は法改正に備えて引数で差し替えられる（既定は現行の値）。

export interface FeeWithholdingRates {
  /** 100 万円以下の部分の税率（既定 0.1021） */
  baseRate: number;
  /** 100 万円を超える部分の税率（既定 0.2042） */
  highRate: number;
  /** 税率が上がるしきい値（既定 1,000,000） */
  threshold: number;
}

export const DEFAULT_RATES: FeeWithholdingRates = {
  baseRate: 0.1021,
  highRate: 0.2042,
  threshold: 1_000_000,
};

export interface FeeInput {
  /** 報酬の金額（円） */
  amount: number;
  /** 消費税の金額（円）。請求書で報酬と区分されていれば源泉徴収の対象から除く。区分されていなければ 0 にして amount に含める */
  consumptionTax?: number;
  /** 司法書士・土地家屋調査士などの報酬: 1 回の支払いにつき 10,000 円を引いてから 10.21% */
  deduct10000?: boolean;
}

export interface FeeWithholdingResult {
  /** 源泉徴収の対象になる金額 */
  taxableBase: number;
  withholding: number;
  /** 実際に振り込む金額 = 報酬 + 消費税 − 源泉徴収税額 */
  netPayment: number;
  /** 請求総額（報酬 + 消費税） */
  gross: number;
}

export class FeeWithholdingError extends Error {}

export function withholdFee(
  input: FeeInput,
  rates: FeeWithholdingRates = DEFAULT_RATES,
): FeeWithholdingResult {
  const tax = input.consumptionTax ?? 0;
  if (!Number.isInteger(input.amount) || input.amount < 0)
    throw new FeeWithholdingError("amount は 0 以上の整数（円）にしてください");
  if (!Number.isInteger(tax) || tax < 0)
    throw new FeeWithholdingError(
      "consumptionTax は 0 以上の整数（円）にしてください",
    );
  if (!(
    rates.baseRate >= 0 &&
    rates.highRate >= rates.baseRate &&
    rates.threshold > 0
  ))
    throw new FeeWithholdingError("税率・しきい値が不正です");
  const base = input.deduct10000
    ? Math.max(0, input.amount - 10_000)
    : input.amount;
  let withholding: number;
  if (input.deduct10000) {
    // 士業などの特例は 10.21% のみ（100 万円超の区分はない）
    withholding = Math.floor(base * rates.baseRate);
  } else if (base <= rates.threshold) {
    withholding = Math.floor(base * rates.baseRate);
  } else {
    withholding =
      Math.floor(rates.threshold * rates.baseRate) +
      Math.floor((base - rates.threshold) * rates.highRate);
  }
  const gross = input.amount + tax;
  return {
    taxableBase: base,
    withholding,
    netPayment: gross - withholding,
    gross,
  };
}
