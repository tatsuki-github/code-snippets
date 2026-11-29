/**
 * 給与・賞与の源泉徴収税額を、国税庁の税額表（引数で渡す）から引く。外部ライブラリ不要。金額は円の整数。
 * 税額表は毎年のように改正されるため、このコードには表を固定しない。`monthlyTable`（給与所得の源泉徴収税額表（月額表）甲欄）と
 * `bonusTable`（賞与に対する源泉徴収税額の算出率の表）を国税庁の公表値から作って渡す。
 * - taxableBase: 総支給額 − 社会保険料等 − 非課税の通勤手当等（税額表を引く「社会保険料等控除後の給与等の金額」）
 * - monthlyWithholding: 月額表（甲欄）を、扶養親族等の数（0〜7 人。7 人超は 1 人ごとに perExtraDependent を控除）で引く
 * - bonusWithholding: 前月の給与（社会保険料等控除後）と扶養親族等の数から算出率を引き、賞与（社会保険料等控除後）× 率（1 円未満切り捨て）
 */
export class WithholdingError extends Error {}
const fail = (m: string): never => { throw new WithholdingError(m); };
const int = (n: number, what: string) => (Number.isSafeInteger(n) && n >= 0 ? n : fail(`${what} は 0 以上の整数（円）で指定してください`));

/** from 以上 to 未満（最後の行だけ to = null）。tax[i] は扶養親族等 i 人の税額（i = 0〜7）。 */
export type MonthlyRow = { from: number; to: number | null; tax: readonly number[] };
/** rates[i] は扶養親族等 i 人の算出率（%、小数 3 桁まで。例 4.084）。 */
export type BonusRow = { from: number; to: number | null; rates: readonly number[] };

function checkRows(rows: readonly { from: number; to: number | null }[], width: (i: number) => number, what: string) {
  if (!rows.length) fail(`${what}が空です`);
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    if (!Number.isSafeInteger(row.from) || row.from < 0 || (prev && prev.to !== row.from)) fail(`${what}の ${i + 1} 行目が前の行と連続していません`);
    if ((row.to === null) !== (i === rows.length - 1) || (row.to !== null && row.to <= row.from)) fail(`${what}の ${i + 1} 行目の範囲が不正です`);
    if (width(i) !== 8) fail(`${what}の ${i + 1} 行目は扶養親族等 0〜7 人の 8 個の値が必要です`);
  });
}

export function taxableBase(o: { gross: number; socialInsurance: number; nonTaxable?: number }): number {
  const base = int(o.gross, '総支給額') - int(o.socialInsurance, '社会保険料等') - int(o.nonTaxable ?? 0, '非課税の手当');
  return base < 0 ? fail('控除が総支給額を超えています') : base;
}

export function monthlyWithholding(table: readonly (MonthlyRow & { tax: readonly number[] })[], base: number, dependents: number, o: { perExtraDependent: number }): number {
  checkRows(table, (i) => table[i]!.tax.length, '月額表');
  if (table.some((r) => r.tax.some((t) => !Number.isSafeInteger(t) || t < 0))) fail('月額表の税額は 0 以上の整数にしてください');
  int(base, '社会保険料等控除後の給与等の金額');
  if (!Number.isSafeInteger(dependents) || dependents < 0) fail('扶養親族等の数は 0 以上の整数で指定してください');
  const row = table.find((r) => base >= r.from && (r.to === null || base < r.to)) ?? fail('該当する行がありません（表の最初の行が 0 円から始まっていません）');
  if (dependents <= 7) return row.tax[dependents]!;
  return Math.max(0, row.tax[7]! - int(o.perExtraDependent, '7 人超の 1 人あたりの控除額') * (dependents - 7));
}

export function bonusWithholding(table: readonly BonusRow[], previousMonthBase: number, dependents: number, bonusBase: number): { rate: number; tax: number } {
  checkRows(table, (i) => table[i]!.rates.length, '賞与の算出率表');
  int(previousMonthBase, '前月の給与等の金額'); int(bonusBase, '賞与等の金額');
  if (!Number.isSafeInteger(dependents) || dependents < 0) fail('扶養親族等の数は 0 以上の整数で指定してください');
  const row = table.find((r) => previousMonthBase >= r.from && (r.to === null || previousMonthBase < r.to)) ?? fail('該当する行がありません');
  const rate = row.rates[Math.min(dependents, 7)]!;
  const permille = Math.round(rate * 1000);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100 || Math.abs(permille - rate * 1000) > 1e-6) fail('算出率は 0〜100 の % で、小数 3 桁までにしてください');
  return { rate, tax: Math.floor((bonusBase * permille) / 100_000) };
}
