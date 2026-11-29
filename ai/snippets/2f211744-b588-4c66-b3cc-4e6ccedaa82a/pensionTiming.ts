// 老齢年金の繰上げ・繰下げ: 受給開始の月齢から、年金額の増減率と、1 年あたり・月額の受給額、
// 65 歳で受け始めた場合との損益分岐の年齢を出す。増減の率は制度の改正で変わるため引数で渡せる（既定は現行の値）。自己完結。

export interface TimingRates {
  /** 繰上げ 1 か月あたりの減額率（既定 0.004 = 0.4%。昭和 37 年 4 月 2 日以後生まれ） */
  earlyPerMonth: number;
  /** 繰下げ 1 か月あたりの増額率（既定 0.007 = 0.7%） */
  deferPerMonth: number;
  /** 繰上げできる最も早い年齢（月数。既定 60 歳 = 720 か月） */
  minMonths: number;
  /** 繰下げできる最も遅い年齢（月数。既定 75 歳 = 900 か月） */
  maxMonths: number;
  /** 基準の受給開始年齢（月数。既定 65 歳 = 780 か月） */
  baseMonths: number;
}

export const DEFAULT_RATES: TimingRates = {
  earlyPerMonth: 0.004,
  deferPerMonth: 0.007,
  minMonths: 60 * 12,
  maxMonths: 75 * 12,
  baseMonths: 65 * 12,
};

export class PensionError extends Error {}

/** 受給開始を age（歳）・months（か月）で指定したときの、65 歳時点の年金額に対する倍率（例: 65 歳 0 か月 → 1、70 歳 → 1.42、60 歳 → 0.76） */
export function adjustmentFactor(
  startAgeYears: number,
  startAgeMonths: number,
  rates: TimingRates = DEFAULT_RATES,
): number {
  if (
    !Number.isInteger(startAgeYears) ||
    !Number.isInteger(startAgeMonths) ||
    startAgeMonths < 0 ||
    startAgeMonths > 11
  )
    throw new PensionError("年齢は歳と月（0〜11）の整数で指定してください");
  const total = startAgeYears * 12 + startAgeMonths;
  if (total < rates.minMonths || total > rates.maxMonths)
    throw new PensionError(
      `受給開始は ${rates.minMonths / 12} 歳〜${rates.maxMonths / 12} 歳の範囲です`,
    );
  const diff = total - rates.baseMonths;
  const factor =
    diff < 0 ? 1 + diff * rates.earlyPerMonth : 1 + diff * rates.deferPerMonth;
  return Math.round(factor * 1_000_000) / 1_000_000;
}

export interface TimingResult {
  startMonths: number;
  factor: number;
  /** 年額（円・円未満切り捨て） */
  annual: number;
  monthly: number;
}

export function pensionAt(
  annualAt65: number,
  startAgeYears: number,
  startAgeMonths = 0,
  rates: TimingRates = DEFAULT_RATES,
): TimingResult {
  if (!(annualAt65 >= 0)) throw new PensionError("年金額は 0 以上");
  const factor = adjustmentFactor(startAgeYears, startAgeMonths, rates);
  const annual = Math.floor(annualAt65 * factor);
  return {
    startMonths: startAgeYears * 12 + startAgeMonths,
    factor,
    annual,
    monthly: Math.floor(annual / 12),
  };
}

/** 65 歳で受け始めた場合と、累計の受取額が等しくなる（逆転する）年齢（歳の小数）。早く受け始めた方が先に多く、遅らせた方が追い付く。 */
export function breakEvenAge(
  startAgeYears: number,
  startAgeMonths: number,
  rates: TimingRates = DEFAULT_RATES,
): number | null {
  const f = adjustmentFactor(startAgeYears, startAgeMonths, rates);
  const start = startAgeYears * 12 + startAgeMonths;
  if (start === rates.baseMonths) return null;
  // 月額を 65 歳基準で 1 として、start から受ける累計 f×(t−start) と、65 歳から受ける累計 (t−65×12) が等しくなる t
  const t = (f * start - rates.baseMonths) / (f - 1);
  return Math.round((t / 12) * 100) / 100;
}
