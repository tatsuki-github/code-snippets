/**
 * 出来高に応じた請求（建設・長期の請負・システム開発）。契約金額に対する累計の出来高（進捗率）から、今回の請求額を出し、
 * 保留金（リテナンス）と前払金の精算、消費税を計算する。金額は円の整数で、端数は切り捨てて累計で合わせる。外部ライブラリ不要。
 */
export type BillingContract = {
  contractAmount: number; // 契約金額（税抜）
  retainageRate?: number; // 保留金の率（0〜1）。出来高の一部を完成・検収まで留保する
  advancePayment?: number; // 前払金（税抜）。出来高に応じて請求から差し引いて精算する
  taxRate?: number; // 消費税率（既定 0.1）
};
export type BillingState = { cumulativeProgress: number; cumulativeGross: number; cumulativeRetainage: number; cumulativeAdvanceSettled: number };
export const initialState: BillingState = { cumulativeProgress: 0, cumulativeGross: 0, cumulativeRetainage: 0, cumulativeAdvanceSettled: 0 };
export class BillingError extends Error {}

export type Invoice = {
  progressThisTime: number; // 今回の出来高（進捗率の差、0〜1）
  gross: number; // 今回の出来高金額（税抜）
  retainage: number; // 今回留保する保留金
  advanceSettlement: number; // 今回差し引く前払金
  taxable: number; // 請求額（税抜）= 出来高金額 - 保留金 - 前払金の精算
  tax: number;
  total: number; // 今回の請求額（税込）
  state: BillingState; // 次回に渡す累計
};

/** cumulativeProgress: 今回までの累計の進捗率（0〜1）。前回より小さくなることは許さない */
export function billThisTime(c: BillingContract, prev: BillingState, cumulativeProgress: number): Invoice {
  if (!Number.isInteger(c.contractAmount) || c.contractAmount <= 0) throw new BillingError('契約金額は正の整数にしてください');
  if (!(cumulativeProgress >= 0 && cumulativeProgress <= 1)) throw new BillingError('進捗率は 0〜1 にしてください');
  if (cumulativeProgress < prev.cumulativeProgress) throw new BillingError('進捗率が前回より下がっています（取り消しは別の処理で）');
  const ret = c.retainageRate ?? 0, adv = c.advancePayment ?? 0, tax = c.taxRate ?? 0.1;
  if (!(ret >= 0 && ret < 1) || !(adv >= 0 && adv <= c.contractAmount)) throw new BillingError('保留金の率・前払金が不正です');
  // 累計で計算して、前回の累計との差を今回とする（端数が累積してずれないように）
  const grossCum = Math.floor(c.contractAmount * cumulativeProgress);
  const retCum = Math.floor(grossCum * ret);
  const advCum = Math.floor(adv * cumulativeProgress);
  const gross = grossCum - prev.cumulativeGross;
  const retainage = retCum - prev.cumulativeRetainage;
  const advanceSettlement = advCum - prev.cumulativeAdvanceSettled;
  const taxable = gross - retainage - advanceSettlement;
  const taxAmount = Math.floor(taxable * tax);
  return {
    progressThisTime: cumulativeProgress - prev.cumulativeProgress, gross, retainage, advanceSettlement, taxable, tax: taxAmount, total: taxable + taxAmount,
    state: { cumulativeProgress, cumulativeGross: grossCum, cumulativeRetainage: retCum, cumulativeAdvanceSettled: advCum },
  };
}
/** 完成・検収時に、留保していた保留金を請求する（累計の保留金の全額） */
export function releaseRetainage(prev: BillingState, taxRate = 0.1) {
  const taxable = prev.cumulativeRetainage, tax = Math.floor(taxable * taxRate);
  return { taxable, tax, total: taxable + tax, state: { ...prev, cumulativeRetainage: 0 } };
}
