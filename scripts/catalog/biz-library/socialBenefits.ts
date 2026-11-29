// 社会保険の給付額の目安: 傷病手当金（健康保険）・育児休業給付金（雇用保険）・基本手当（失業給付）。
// 上限・下限・給付率の表は毎年変わるため、すべて引数で渡す（数値を埋め込まない）。自己完結（外部依存なし）。

export class BenefitError extends Error {}

const yen = (n: number): number => Math.round(n);

function positive(n: number, label: string): void {
  if (!Number.isFinite(n) || n < 0)
    throw new BenefitError(`${label} は 0 以上の数値にしてください`);
}

// ---- 傷病手当金（健康保険）----
export interface SickPayInput {
  /** 支給開始日以前 12 か月の標準報酬月額（円）。12 か月に満たなければある分だけ（協会けんぽは平均 or 全体の平均の低い方を呼び出し側で選ぶ） */
  monthlyStandardRemunerations: readonly number[];
  /** 支給の対象日数（待期 3 日の後の、労務不能で給与が出ない日数） */
  days: number;
  /** 支給率（既定 2/3） */
  rate?: number;
}
export function sickPay(i: SickPayInput): {
  dailyAmount: number;
  total: number;
} {
  if (i.monthlyStandardRemunerations.length === 0)
    throw new BenefitError("標準報酬月額が必要です");
  i.monthlyStandardRemunerations.forEach((m) => positive(m, "標準報酬月額"));
  if (!Number.isInteger(i.days) || i.days < 0)
    throw new BenefitError("days は 0 以上の整数");
  const avg =
    i.monthlyStandardRemunerations.reduce((s, m) => s + m, 0) /
    i.monthlyStandardRemunerations.length;
  const daily = yen((avg / 30) * (i.rate ?? 2 / 3));
  return { dailyAmount: daily, total: daily * i.days };
}

// ---- 育児休業給付金（雇用保険）----
export interface ChildcareLeaveInput {
  /** 休業開始前 6 か月の賃金の合計（円・賞与を除く） */
  wagesBefore6Months: number;
  /** 支給対象の日数（1 か月 30 日で数える。支給単位期間ごとに渡す） */
  days: number;
  /** 休業開始から数えた通算の日数の開始位置（0 始まり）。180 日までは 67%、以降は 50% */
  startDayIndex?: number;
  /** 賃金日額の上限・下限（円。毎年 8 月に改定されるので最新を渡す） */
  dailyWageMax: number;
  dailyWageMin: number;
  /** 率（既定 0.67 と 0.5・切り替えは 180 日） */
  highRate?: number;
  lowRate?: number;
  switchDay?: number;
}
export function childcareLeavePay(i: ChildcareLeaveInput): {
  dailyWage: number;
  amount: number;
  days67: number;
  days50: number;
} {
  positive(i.wagesBefore6Months, "賃金合計");
  if (!(i.dailyWageMax >= i.dailyWageMin && i.dailyWageMin >= 0))
    throw new BenefitError("賃金日額の上限・下限が不正です");
  if (!Number.isInteger(i.days) || i.days < 0)
    throw new BenefitError("days は 0 以上の整数");
  const start = i.startDayIndex ?? 0;
  const sw = i.switchDay ?? 180;
  const dailyWage = Math.min(
    i.dailyWageMax,
    Math.max(i.dailyWageMin, Math.floor(i.wagesBefore6Months / 180)),
  );
  const days67 = Math.max(0, Math.min(i.days, sw - start));
  const days50 = i.days - days67;
  const amount = yen(
    dailyWage * days67 * (i.highRate ?? 0.67) +
      dailyWage * days50 * (i.lowRate ?? 0.5),
  );
  return { dailyWage, amount, days67, days50 };
}

// ---- 基本手当（失業給付）----
export interface BasicAllowanceBand {
  /** この賃金日額以下の区分 */
  upTo: number;
  /** 給付率（0.8 など。区分の中で連続的に変わる場合は rateAt を使う） */
  rate: number;
}
export interface BasicAllowanceInput {
  /** 離職前 6 か月の賃金の合計（円・賞与を除く） */
  wagesBefore6Months: number;
  /** 賃金日額の上限・下限、基本手当日額の上限（円）。年齢区分ごとに呼び出し側が選んで渡す */
  dailyWageMax: number;
  dailyWageMin: number;
  dailyAllowanceMax: number;
  /** 賃金日額に応じた給付率の表（昇順・最後は Infinity）。区分内の傾きは含まず、その区分の率を一律に使う簡易版 */
  bands: readonly BasicAllowanceBand[];
}
export function basicAllowance(i: BasicAllowanceInput): {
  dailyWage: number;
  rate: number;
  dailyAllowance: number;
} {
  positive(i.wagesBefore6Months, "賃金合計");
  if (i.bands.length === 0 || i.bands[i.bands.length - 1]!.upTo !== Infinity)
    throw new BenefitError("bands の最後の upTo は Infinity");
  const dailyWage = Math.min(
    i.dailyWageMax,
    Math.max(i.dailyWageMin, Math.floor(i.wagesBefore6Months / 180)),
  );
  const band = i.bands.find((b) => dailyWage <= b.upTo)!;
  const dailyAllowance = Math.min(
    i.dailyAllowanceMax,
    Math.floor(dailyWage * band.rate),
  );
  return { dailyWage, rate: band.rate, dailyAllowance };
}
