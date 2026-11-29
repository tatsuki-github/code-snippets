// 割増賃金（残業代）の計算: 月給から 1 時間あたりの基礎賃金（除外できる手当を除く）を出し、
// 時間外 25%・深夜 25%・法定休日 35%・月 60 時間超の時間外 50% の割増を重ねて計算する。自己完結（外部依存なし）。
// 割増率は引数で差し替えられる（既定は労基法 37 条）。

export interface PayRates {
  overtime: number;
  night: number;
  holiday: number;
  /** 月 60 時間を超えた時間外の率（既定 0.5） */
  overtimeOver60: number;
}
export const DEFAULT_RATES: PayRates = {
  overtime: 0.25,
  night: 0.25,
  holiday: 0.35,
  overtimeOver60: 0.5,
};

export interface MonthlyWage {
  /** 基本給など、割増の基礎に入る月額 */
  base: number;
  /** 割増の基礎に入る手当（役職手当・資格手当など） */
  includedAllowances?: number;
  /** 年間の所定休日数。月平均所定労働時間の計算に使う */
  annualHolidays: number;
  /** 1 日の所定労働時間 */
  dailyHours: number;
}

export interface WorkedHours {
  /** 法定時間外（深夜・休日を除く） */
  overtime: number;
  /** 深夜（22 時〜5 時）の労働のうち、時間外でないもの（所定内の深夜） */
  nightOnly?: number;
  /** 時間外かつ深夜 */
  overtimeNight?: number;
  /** 法定休日労働（深夜を除く） */
  holiday?: number;
  /** 法定休日の深夜 */
  holidayNight?: number;
}

export class PayError extends Error {}

/** 月平均所定労働時間 = (365 − 年間休日) × 1 日の所定時間 ÷ 12 */
export function monthlyScheduledHours(
  annualHolidays: number,
  dailyHours: number,
): number {
  if (
    !(annualHolidays >= 0 && annualHolidays < 365) ||
    !(dailyHours > 0 && dailyHours <= 24)
  )
    throw new PayError("年間休日・1 日の所定労働時間が不正です");
  return ((365 - annualHolidays) * dailyHours) / 12;
}

/** 1 時間あたりの基礎賃金（円・小数のまま） */
export function hourlyBase(w: MonthlyWage): number {
  if (!(w.base >= 0) || !((w.includedAllowances ?? 0) >= 0))
    throw new PayError("月額が不正です");
  return (
    (w.base + (w.includedAllowances ?? 0)) /
    monthlyScheduledHours(w.annualHolidays, w.dailyHours)
  );
}

export interface PayResult {
  hourly: number;
  items: { label: string; hours: number; rate: number; amount: number }[];
  total: number;
}

/** 割増賃金の合計。各項目を円未満四捨五入し、合計は項目の和。overtime が 60 時間を超えた分は 50%。 */
export function calcPremiumPay(
  wage: MonthlyWage,
  worked: WorkedHours,
  rates: PayRates = DEFAULT_RATES,
): PayResult {
  const hourly = hourlyBase(wage);
  const w = {
    overtime: worked.overtime,
    nightOnly: worked.nightOnly ?? 0,
    overtimeNight: worked.overtimeNight ?? 0,
    holiday: worked.holiday ?? 0,
    holidayNight: worked.holidayNight ?? 0,
  };
  for (const [k, v] of Object.entries(w))
    if (!(v >= 0)) throw new PayError(`時間は 0 以上にしてください: ${k}`);
  // 月 60 時間の判定には、深夜の時間外も含めた時間外の合計を数える（休日は含めない）
  const totalOvertime = w.overtime + w.overtimeNight;
  const over60 = Math.max(0, totalOvertime - 60);
  const over60Plain = Math.min(over60, w.overtime);
  const over60Night = over60 - over60Plain;
  const items: PayResult["items"] = [];
  const add = (label: string, hours: number, rate: number) => {
    if (hours > 0)
      items.push({
        label,
        hours,
        rate,
        amount: Math.round(hourly * hours * rate),
      });
  };
  add("時間外", w.overtime - over60Plain, rates.overtime);
  add("時間外（月 60 時間超）", over60Plain, rates.overtimeOver60);
  add(
    "時間外・深夜",
    w.overtimeNight - over60Night,
    rates.overtime + rates.night,
  );
  add(
    "時間外（月 60 時間超）・深夜",
    over60Night,
    rates.overtimeOver60 + rates.night,
  );
  add("深夜", w.nightOnly, rates.night);
  add("法定休日", w.holiday, rates.holiday);
  add("法定休日・深夜", w.holidayNight, rates.holiday + rates.night);
  return { hourly, items, total: items.reduce((s, i) => s + i.amount, 0) };
}
