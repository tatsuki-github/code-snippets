/**
 * 住民税（個人住民税）の特別徴収（給与天引き）の月割り。外部ライブラリ不要。金額は円の整数。
 * 年税額を 6 月分〜翌年 5 月分の 12 回に分ける。7 月〜翌年 5 月（11 回）は 年税額 ÷ 12 を 100 円未満切り捨てした額、
 * 6 月分は年税額から 11 回分を引いた残り（端数をまとめて負担する）。
 */
export class ResidentTaxError extends Error {}

export type ResidentTaxMonth = { month: number; amount: number };

/** 年税額を 12 回に分ける。戻り値は 6, 7, …, 12, 1, …, 5 月の順。 */
export function residentTaxSchedule(annualTax: number): ResidentTaxMonth[] {
  if (!Number.isSafeInteger(annualTax) || annualTax < 0) throw new ResidentTaxError('年税額は 0 以上の整数（円）で指定してください');
  const regular = Math.floor(annualTax / 12 / 100) * 100;
  const june = annualTax - regular * 11;
  return [6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5].map((month) => ({ month, amount: month === 6 ? june : regular }));
}

/** 年の途中の入社などで、特別徴収の開始が遅れる場合: 残りの月数で、年税額（または未納分）を同じ規則で割る（最初の月が端数を持つ）。 */
export function remainingSchedule(remainingTax: number, months: readonly number[]): ResidentTaxMonth[] {
  if (!Number.isSafeInteger(remainingTax) || remainingTax < 0) throw new ResidentTaxError('残りの税額は 0 以上の整数（円）で指定してください');
  if (!months.length || months.some((m) => !Number.isInteger(m) || m < 1 || m > 12) || new Set(months).size !== months.length) throw new ResidentTaxError('月は 1〜12 の重複しない整数で指定してください');
  const regular = Math.floor(remainingTax / months.length / 100) * 100;
  return months.map((month, i) => ({ month, amount: i === 0 ? remainingTax - regular * (months.length - 1) : regular }));
}
