/** 日本の消費税計算（標準税率 10% / 軽減税率 8%）。インボイス制度に合わせ、税率ごとに請求書 1 枚につき 1 回だけ端数処理する。 */
import { divideRound, type Rounding } from './money';

/** 税率（%）。現行は 10 / 8 / 0 だが、改正に備えて 0〜100 の整数なら受け付ける。どの日付にどの税率を使うかは effectiveDated（有効期間つきの値）で引く。 */
export type TaxRate = number;
export type InvoiceLine = { amount: number; rate: TaxRate }; // amount: 円（整数）。値引きは負数
export type PriceMode = 'exclusive' | 'inclusive'; // 税抜価格で入力 / 税込価格で入力

export type RateSummary = { rate: TaxRate; subtotal: number; tax: number; total: number };
export type InvoiceSummary = { byRate: RateSummary[]; subtotal: number; tax: number; total: number };

/** 税抜金額から消費税額を計算する。 */
export const taxOnExclusive = (amount: number, rate: TaxRate, rounding: Rounding = 'floor') => divideRound(amount * rate, 100, rounding);
/** 税込金額に含まれる消費税額を計算する。 */
export const taxInInclusive = (amount: number, rate: TaxRate, rounding: Rounding = 'floor') => divideRound(amount * rate, 100 + rate, rounding);

export function summarizeInvoice(lines: readonly InvoiceLine[], options: { priceMode?: PriceMode; rounding?: Rounding } = {}): InvoiceSummary {
  const mode = options.priceMode ?? 'exclusive';
  const rounding = options.rounding ?? 'floor';
  const groups = new Map<TaxRate, number>();
  for (const l of lines) {
    if (!Number.isSafeInteger(l.amount)) throw new RangeError('amount must be an integer (yen)');
    if (!Number.isInteger(l.rate) || l.rate < 0 || l.rate > 100) throw new RangeError('rate must be an integer percent between 0 and 100');
    groups.set(l.rate, (groups.get(l.rate) ?? 0) + l.amount);
  }
  const byRate: RateSummary[] = [...groups].sort((a, b) => b[0] - a[0]).map(([rate, sum]) => {
    if (mode === 'exclusive') {
      const tax = taxOnExclusive(sum, rate, rounding);
      return { rate, subtotal: sum, tax, total: sum + tax };
    }
    const tax = taxInInclusive(sum, rate, rounding);
    return { rate, subtotal: sum - tax, tax, total: sum };
  });
  const sum = (f: (r: RateSummary) => number) => byRate.reduce((a, r) => a + f(r), 0);
  return { byRate, subtotal: sum((r) => r.subtotal), tax: sum((r) => r.tax), total: sum((r) => r.total) };
}
