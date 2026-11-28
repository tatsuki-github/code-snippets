/**
 * 消費税の簡易課税（みなし仕入率）と 2 割特例の納付税額の概算。課税売上から、国税（消費税）と地方消費税を出す。
 * 課税標準額は税率ごとに 1,000 円未満切り捨て、国税の納付額は 100 円未満切り捨て。外部ライブラリ不要。
 * 2 割特例は 2023-10-01〜2026-09-30 を含む課税期間までの経過措置。以降の期間では使えない（isTwentyPercentAvailable で確認）。
 */
export type Category = 1 | 2 | 3 | 4 | 5 | 6;
/** 第 1 種 卸売 90% / 第 2 種 小売 80% / 第 3 種 製造等 70% / 第 4 種 その他 60% / 第 5 種 サービス等 50% / 第 6 種 不動産 40% */
export const DEEMED_RATE: Record<Category, number> = { 1: 0.9, 2: 0.8, 3: 0.7, 4: 0.6, 5: 0.5, 6: 0.4 };
/** 国税の税率: 標準 10%（国 7.8% + 地方 2.2%）、軽減 8%（国 6.24% + 地方 1.76%） */
const NATIONAL: Record<10 | 8, number> = { 10: 0.078, 8: 0.0624 };
export type Sale = { category: Category; taxRate: 10 | 8; amount: number }; // amount: 税抜の課税売上（円）

export class SimplifiedTaxError extends Error {}

const floorTo = (n: number, unit: number) => Math.floor(n / unit) * unit;

/** 売上を税率ごとにまとめ、課税標準額（1,000 円未満切り捨て）に対する国税額を、種類別に按分して返す */
function nationalTaxByCategory(sales: Sale[]) {
  const byRate = new Map<number, Sale[]>();
  for (const s of sales) {
    if (!(s.category in DEEMED_RATE) || !(s.taxRate in NATIONAL) || !Number.isFinite(s.amount) || s.amount < 0) throw new SimplifiedTaxError(`不正な売上です: ${JSON.stringify(s)}`);
    byRate.set(s.taxRate, [...(byRate.get(s.taxRate) ?? []), s]);
  }
  const tax: Record<number, number> = {};
  let total = 0;
  for (const [rate, list] of byRate) {
    const base = floorTo(list.reduce((a, s) => a + s.amount, 0), 1000);
    const rateTax = Math.floor(base * NATIONAL[rate as 10 | 8]);
    total += rateTax;
    const sum = list.reduce((a, s) => a + s.amount, 0);
    for (const s of list) tax[s.category] = (tax[s.category] ?? 0) + (sum === 0 ? 0 : (rateTax * s.amount) / sum);
  }
  return { tax, total };
}

export type Result = { salesTax: number; deduction: number; payableNational: number; local: number; total: number; method: string };
function finish(salesTax: number, deduction: number, method: string): Result {
  const payableNational = Math.max(0, floorTo(salesTax - Math.floor(deduction), 100));
  const local = floorTo(Math.floor((payableNational * 22) / 78), 100);
  return { salesTax, deduction: Math.floor(deduction), payableNational, local, total: payableNational + local, method };
}

/**
 * 簡易課税。複数の事業がある場合は、原則（種類ごとの国税額 × みなし仕入率）と、
 * 1 種類の売上が全体の 75% 以上のときの特例（全体にその種類の率）の両方を計算し、納付が少ない方を採用する。
 */
export function simplifiedTax(sales: Sale[]): Result & { alternatives: Result[] } {
  const { tax, total } = nationalTaxByCategory(sales);
  const principle = Object.entries(tax).reduce((s, [c, t]) => s + t * DEEMED_RATE[Number(c) as Category], 0);
  const results = [finish(total, principle, '原則（種類ごとのみなし仕入率）')];
  const sumAmount = sales.reduce((a, s) => a + s.amount, 0);
  for (const c of Object.keys(DEEMED_RATE).map(Number) as Category[]) {
    const part = sales.filter((s) => s.category === c).reduce((a, s) => a + s.amount, 0);
    if (sumAmount > 0 && part / sumAmount >= 0.75) results.push(finish(total, total * DEEMED_RATE[c], `75% 特例（第 ${c} 種の率を全体に適用）`));
  }
  const best = results.reduce((a, b) => (b.total < a.total ? b : a));
  return { ...best, alternatives: results };
}

/** 2 割特例: 売上税額（国税）の 20% を納付。インボイス登録を機に課税事業者になった小規模事業者向けの経過措置 */
export function twentyPercentSpecial(sales: Sale[]): Result {
  const { total } = nationalTaxByCategory(sales);
  return finish(total, total * 0.8, '2 割特例');
}
/** 2 割特例を使える課税期間か（課税期間の初日が 2023-10-01〜2026-09-30 に属する） */
export const isTwentyPercentAvailable = (periodStart: string) => /^\d{4}-\d{2}-\d{2}$/.test(periodStart) && periodStart >= '2023-10-01' && periodStart <= '2026-09-30';
