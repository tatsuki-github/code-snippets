// 時間外労働の上限チェック（労基法 36 条・36 協定。2019 年 4 月施行・中小企業は 2020 年 4 月）。
// 月ごとの法定時間外労働と法定休日労働の時間から、原則の上限と特別条項の上限への違反を一覧にする。自己完結。
// 上限の数値は引数で差し替えられる（既定は現行法の値）。

export interface MonthHours {
  /** 年月（"2026-04"）。時系列に並べて渡す */
  month: string;
  /** 法定時間外労働の時間（法定休日労働を除く） */
  overtime: number;
  /** 法定休日労働の時間 */
  holiday: number;
}

export interface OvertimeLimits {
  /** 原則の月の上限（既定 45 時間・時間外のみ） */
  monthly: number;
  /** 原則の年の上限（既定 360 時間・時間外のみ） */
  yearly: number;
  /** 特別条項: 年の上限（既定 720 時間・時間外のみ） */
  specialYearly: number;
  /** 特別条項: 単月は「この時間未満」（既定 100 時間・時間外＋休日） */
  specialMonthlyLessThan: number;
  /** 特別条項: 複数月平均の上限（既定 80 時間・時間外＋休日） */
  specialAverage: number;
  /** 特別条項で月 45 時間を超えられる月数（既定 年 6 回まで） */
  specialMonthsPerYear: number;
}

export const DEFAULT_LIMITS: OvertimeLimits = {
  monthly: 45,
  yearly: 360,
  specialYearly: 720,
  specialMonthlyLessThan: 100,
  specialAverage: 80,
  specialMonthsPerYear: 6,
};

export type ViolationKind =
  | "monthly-over-45"
  | "yearly-over-360"
  | "special-yearly"
  | "special-month-100"
  | "special-average-80"
  | "special-months-count";

export interface Violation {
  kind: ViolationKind;
  /** 該当する年月（範囲のときは最後の月） */
  month?: string;
  value: number;
  limit: number;
  /** 特別条項の協定がなければ違反になるか（false なら協定があっても違反） */
  excusedBySpecialClause: boolean;
}

export class OvertimeError extends Error {}

export interface OvertimeCheck {
  violations: Violation[];
  /** 特別条項の協定があることを前提にした場合の違反（法律上の絶対的な上限） */
  hardViolations: Violation[];
  monthsOver45: number;
  yearlyOvertime: number;
}

/** 直近 12 か月（以下）の時間外労働を点検する。months は古い順。 */
export function checkOvertime(
  months: readonly MonthHours[],
  limits: OvertimeLimits = DEFAULT_LIMITS,
): OvertimeCheck {
  if (months.length === 0 || months.length > 12)
    throw new OvertimeError("months は 1〜12 か月分を古い順に渡してください");
  for (const m of months)
    if (!(m.overtime >= 0) || !(m.holiday >= 0))
      throw new OvertimeError(`時間は 0 以上にしてください: ${m.month}`);
  const violations: Violation[] = [];
  const hard: Violation[] = [];
  const push = (v: Violation) => {
    violations.push(v);
    if (!v.excusedBySpecialClause) hard.push(v);
  };
  const eps = 1e-9;
  let yearly = 0;
  let over45 = 0;
  for (const m of months) {
    yearly += m.overtime;
    if (m.overtime > limits.monthly + eps) over45++;
    // 時間外＋休日が 100 時間以上は、特別条項があっても違反
    const sum = m.overtime + m.holiday;
    if (sum >= limits.specialMonthlyLessThan - eps)
      push({
        kind: "special-month-100",
        month: m.month,
        value: sum,
        limit: limits.specialMonthlyLessThan,
        excusedBySpecialClause: false,
      });
  }
  // 原則（特別条項なし）の月 45 時間: 超えた月ごと
  for (const m of months) {
    if (m.overtime > limits.monthly + eps)
      violations.push({
        kind: "monthly-over-45",
        month: m.month,
        value: m.overtime,
        limit: limits.monthly,
        excusedBySpecialClause: true,
      });
  }
  if (yearly > limits.yearly + eps)
    violations.push({
      kind: "yearly-over-360",
      value: yearly,
      limit: limits.yearly,
      excusedBySpecialClause: true,
    });
  if (yearly > limits.specialYearly + eps)
    push({
      kind: "special-yearly",
      value: yearly,
      limit: limits.specialYearly,
      excusedBySpecialClause: false,
    });
  if (over45 > limits.specialMonthsPerYear)
    push({
      kind: "special-months-count",
      value: over45,
      limit: limits.specialMonthsPerYear,
      excusedBySpecialClause: false,
    });
  // 2〜6 か月のどの区間の平均も 80 時間以下（時間外＋休日）
  for (let len = 2; len <= 6; len++) {
    for (let i = 0; i + len <= months.length; i++) {
      const slice = months.slice(i, i + len);
      const avg = slice.reduce((s, m) => s + m.overtime + m.holiday, 0) / len;
      if (avg > limits.specialAverage + eps)
        push({
          kind: "special-average-80",
          month: slice[len - 1]!.month,
          value: Math.round(avg * 100) / 100,
          limit: limits.specialAverage,
          excusedBySpecialClause: false,
        });
    }
  }
  return {
    violations,
    hardViolations: hard,
    monthsOver45: over45,
    yearlyOvertime: yearly,
  };
}
