/**
 * 退職金の退職所得控除・退職所得・所得税額（源泉徴収）の計算。外部ライブラリ不要。金額は円の整数。
 * - serviceYears: 勤続年数（勤続期間の初日から末日までを数え、1 年未満の端数は 1 年に切り上げ）
 * - retirementDeduction: 退職所得控除額（20 年以下は 40 万円 × 年数・最低 80 万円、20 年超は 800 万円 + 70 万円 × 20 年を超える年数、障害退職は +100 万円）
 * - retirementTaxableIncome: 退職所得（(収入 − 控除) の 2 分の 1。勤続 5 年以下の役員等は 2 分の 1 なし、勤続 5 年以下の一般従業員は 300 万円を超える部分に 2 分の 1 を適用しない。1,000 円未満切り捨て）
 * - incomeTax: 課税所得に所得税の速算表と復興特別所得税（2.1%）を掛けた源泉徴収税額（速算表・税率は引数で差し替え可）
 * 税制は改正されるため、適用する年分の国税庁の通達（退職所得の源泉徴収票・源泉徴収税額表）で確認すること。
 */
export class RetirementIncomeError extends Error {}
const fail = (m: string): never => { throw new RetirementIncomeError(m); };
const yen = (n: number, what: string) => (Number.isSafeInteger(n) && n >= 0 ? n : fail(`${what} は 0 以上の整数（円）で指定してください`));

function ymd(iso: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return fail(`日付は YYYY-MM-DD で指定してください: ${iso}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])] as [number, number, number];
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) fail(`存在しない日付です: ${iso}`);
  return [y, mo, d];
}

/** 勤続年数。勤続期間は入社日から退職日までを含めて数え、1 年未満の端数は切り上げる（例: 2020-04-01〜2026-03-31 は 6 年、2026-04-01 まで在籍なら 7 年）。 */
export function serviceYears(start: string, end: string): number {
  const [sy, sm, sd] = ymd(start);
  const [ey, em, ed] = ymd(end);
  const endExclusive = Date.UTC(ey, em - 1, ed + 1);
  const from = Date.UTC(sy, sm - 1, sd);
  if (endExclusive <= from) fail('退職日は入社日以降にしてください');
  let years = ey - sy + 1;
  while (years > 0 && Date.UTC(sy + years, sm - 1, sd) > endExclusive) years--;
  return Date.UTC(sy + years, sm - 1, sd) === endExclusive ? years : years + 1;
}

/** 退職所得控除額。 */
export function retirementDeduction(years: number, o: { disability?: boolean } = {}): number {
  if (!Number.isSafeInteger(years) || years < 1) fail('勤続年数は 1 以上の整数で指定してください');
  const base = years <= 20 ? Math.max(400_000 * years, 800_000) : 8_000_000 + 700_000 * (years - 20);
  return base + (o.disability ? 1_000_000 : 0);
}

export type RetirementOptions = { years: number; /** 特定役員退職手当等（勤続 5 年以下の役員等）。2 分の 1 を適用しない。 */ executive?: boolean; disability?: boolean };
export type RetirementIncome = { deduction: number; difference: number; taxableIncome: number; halved: boolean };

/** 退職所得（課税退職所得金額）。収入が控除額以下なら 0。 */
export function retirementTaxableIncome(payment: number, o: RetirementOptions): RetirementIncome {
  yen(payment, '退職手当等の収入金額');
  const deduction = retirementDeduction(o.years, { disability: o.disability });
  const difference = Math.max(0, payment - deduction);
  const short = o.years <= 5;
  let income: number;
  let halved = true;
  if (short && o.executive) { income = difference; halved = false; }
  else if (short && difference > 3_000_000) { income = difference - 1_500_000; halved = false; }
  else income = Math.floor(difference / 2);
  return { deduction, difference, taxableIncome: Math.floor(income / 1000) * 1000, halved };
}

export type TaxBracket = { upTo: number | null; rate: number; deduct: number };
/** 所得税の速算表（平成 27 年分以降）。 */
export const INCOME_TAX_BRACKETS: readonly TaxBracket[] = [
  { upTo: 1_950_000, rate: 0.05, deduct: 0 }, { upTo: 3_300_000, rate: 0.1, deduct: 97_500 }, { upTo: 6_950_000, rate: 0.2, deduct: 427_500 },
  { upTo: 9_000_000, rate: 0.23, deduct: 636_000 }, { upTo: 18_000_000, rate: 0.33, deduct: 1_536_000 }, { upTo: 40_000_000, rate: 0.4, deduct: 2_796_000 },
  { upTo: null, rate: 0.45, deduct: 4_796_000 },
];

/** 課税所得から所得税（基準所得税額）と復興特別所得税を求める。復興特別所得税率は 1,000 分率（既定 21 = 2.1%）。 */
export function incomeTax(taxable: number, o: { brackets?: readonly TaxBracket[]; reconstructionPermille?: number } = {}) {
  yen(taxable, '課税所得');
  const brackets = o.brackets ?? INCOME_TAX_BRACKETS;
  const bracket = brackets.find((b) => b.upTo === null || taxable <= b.upTo);
  if (!bracket) return fail('速算表に該当する区分がありません');
  const permille = o.reconstructionPermille ?? 21;
  if (!Number.isSafeInteger(permille) || permille < 0) fail('復興特別所得税率は 0 以上の整数（1,000 分率）で指定してください');
  const base = Math.max(0, Math.floor(taxable * bracket.rate - bracket.deduct));
  const surtax = Math.floor((base * permille) / 1000);
  return { base, surtax, total: base + surtax };
}
