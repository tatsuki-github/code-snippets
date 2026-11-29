/**
 * 個人の所得税・住民税の控除の目安の計算（医療費控除・セルフメディケーション税制・ふるさと納税の寄附上限額の目安）。外部ライブラリ不要。金額は円の整数。
 * - medicalDeduction: 医療費控除 = 支払った医療費 − 保険金等で補填される金額 − min(10 万円, 総所得金額等 × 5%)。上限 200 万円
 * - selfMedicationDeduction: セルフメディケーション税制 = 対象医薬品の購入額 − 補填額 − 1.2 万円。上限 8.8 万円（医療費控除とは選択適用）
 * - furusatoLimit: ふるさと納税で自己負担 2,000 円に収まる寄附額の上限の目安 = 住民税所得割額 × 20% ÷ (90% − 所得税の限界税率 × 1.021) + 2,000 円
 * 制度は改正されるため、適用年分の国税庁・総務省の資料で確認する。ふるさと納税の上限は目安で、正確な額は寄附先の控除シミュレーションで確認する。
 */
export class DeductionError extends Error {}
const fail = (m: string): never => { throw new DeductionError(m); };
const yen = (n: number, what: string) => (Number.isSafeInteger(n) && n >= 0 ? n : fail(`${what} は 0 以上の整数（円）で指定してください`));

export function medicalDeduction(o: { paid: number; reimbursed?: number; totalIncome: number }): number {
  const paid = yen(o.paid, '支払った医療費'), reimbursed = yen(o.reimbursed ?? 0, '補填される金額'), income = yen(o.totalIncome, '総所得金額等');
  const threshold = Math.min(100_000, Math.floor(income * 0.05));
  return Math.min(2_000_000, Math.max(0, paid - reimbursed - threshold));
}

export function selfMedicationDeduction(o: { purchased: number; reimbursed?: number }): number {
  return Math.min(88_000, Math.max(0, yen(o.purchased, '対象医薬品の購入額') - yen(o.reimbursed ?? 0, '補填される金額') - 12_000));
}

/** 所得税の限界税率（%）は 5・10・20・23・33・40・45 のいずれか。 */
export function furusatoLimit(o: { residentTaxIncomePortion: number; marginalIncomeTaxPercent: 5 | 10 | 20 | 23 | 33 | 40 | 45 }): number {
  const portion = yen(o.residentTaxIncomePortion, '住民税の所得割額');
  if (![5, 10, 20, 23, 33, 40, 45].includes(o.marginalIncomeTaxPercent)) fail('所得税の限界税率は 5・10・20・23・33・40・45 のいずれかで指定してください');
  const denominator = 0.9 - (o.marginalIncomeTaxPercent / 100) * 1.021;
  return Math.floor((portion * 0.2) / denominator + 1e-9) + 2_000;
}
