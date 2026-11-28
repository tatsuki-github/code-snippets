/**
 * 不動産投資の利回りと返済余力（表面利回り・実質利回り・NOI・DSCR・自己資金に対する利回り・損益分岐の入居率）。
 * 金額は円。割合は 0〜1 の小数で返す。外部ライブラリ不要。
 */
export type Property = {
  price: number; // 物件価格
  acquisitionCosts?: number; // 購入時の諸費用（仲介手数料・登録免許税・不動産取得税など）
  annualRent: number; // 満室時の年間賃料収入
  vacancyRate?: number; // 想定の空室率（0〜1）。既定 0
  annualExpenses?: number; // 年間の運営費（管理費・修繕積立・固定資産税・保険など。ローン返済は含めない）
  loan?: { amount: number; annualRate: number; years: number }; // 元利均等・月払い
};
const pmt = (principal: number, annualRate: number, years: number) => {
  const n = years * 12, r = annualRate / 12;
  return r === 0 ? principal / n : (principal * r) / (1 - (1 + r) ** -n);
};

export function analyze(p: Property) {
  if (!(p.price > 0) || !(p.annualRent >= 0)) throw new RangeError('価格は正、年間賃料は 0 以上にしてください');
  const vac = p.vacancyRate ?? 0;
  if (!(vac >= 0 && vac < 1)) throw new RangeError('空室率は 0 以上 1 未満にしてください');
  const costs = p.acquisitionCosts ?? 0, expenses = p.annualExpenses ?? 0;
  const effectiveRent = p.annualRent * (1 - vac);
  const noi = effectiveRent - expenses; // 純収益（ローン返済・減価償却を除く）
  const invested = p.price + costs;
  const result = {
    grossYield: p.annualRent / p.price, // 表面利回り
    netYield: noi / invested, // 実質利回り（NOI 利回り）
    noi,
    effectiveRent,
    breakEvenOccupancy: p.annualRent === 0 ? null : expenses / p.annualRent, // 運営費を賄える最低の入居率（返済前）
  };
  if (!p.loan) return { ...result, equity: invested, cashFlow: noi, dscr: null, cashOnCash: noi / invested, annualDebtService: 0, breakEvenOccupancyWithDebt: result.breakEvenOccupancy };
  const { amount, annualRate, years } = p.loan;
  if (!(amount >= 0 && amount <= invested) || !(annualRate >= 0) || !(years > 0)) throw new RangeError('借入の条件が不正です');
  const annualDebtService = amount === 0 ? 0 : pmt(amount, annualRate, years) * 12;
  const equity = invested - amount;
  const cashFlow = noi - annualDebtService; // 税引前のキャッシュフロー
  return {
    ...result, equity, annualDebtService, cashFlow,
    dscr: annualDebtService === 0 ? null : noi / annualDebtService, // 返済余力。1.2 以上が目安（金融機関により異なる）
    cashOnCash: equity === 0 ? null : cashFlow / equity, // 自己資金に対する利回り
    breakEvenOccupancyWithDebt: p.annualRent === 0 ? null : (expenses + annualDebtService) / p.annualRent,
  };
}
