// 体格と栄養の計算: BMI と日本肥満学会の区分、標準体重（BMI 22）、基礎代謝（Mifflin-St Jeor 式）、
// 1 日の消費エネルギー（活動係数）、PFC（たんぱく質・脂質・炭水化物）のエネルギー比。自己完結（外部依存なし）。
// 診断・治療の判断には使わない（目安の計算）。

export class BodyMetricsError extends Error {}

function positive(n: number, label: string, max: number): void {
  if (!Number.isFinite(n) || n <= 0 || n > max)
    throw new BodyMetricsError(`${label} が範囲外です: ${n}`);
}

export function bmi(heightCm: number, weightKg: number): number {
  positive(heightCm, "身長(cm)", 300);
  positive(weightKg, "体重(kg)", 700);
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export type BmiClass =
  "低体重" | "普通体重" | "肥満(1度)" | "肥満(2度)" | "肥満(3度)" | "肥満(4度)";

/** 日本肥満学会の判定基準: 18.5 未満 低体重、18.5〜25 未満 普通、25〜30 未満 1 度、30〜35 未満 2 度、35〜40 未満 3 度、40 以上 4 度 */
export function classifyBmi(value: number): BmiClass {
  if (!Number.isFinite(value) || value <= 0)
    throw new BodyMetricsError("BMI が不正です");
  if (value < 18.5) return "低体重";
  if (value < 25) return "普通体重";
  if (value < 30) return "肥満(1度)";
  if (value < 35) return "肥満(2度)";
  if (value < 40) return "肥満(3度)";
  return "肥満(4度)";
}

/** 標準体重 = 身長(m)² × 22（kg・小数 1 桁） */
export function idealWeightKg(heightCm: number): number {
  positive(heightCm, "身長(cm)", 300);
  const m = heightCm / 100;
  return Math.round(m * m * 22 * 10) / 10;
}

export type Sex = "male" | "female";

/** 基礎代謝（kcal/日）Mifflin-St Jeor: 10×体重 + 6.25×身長 − 5×年齢 + (男 +5 / 女 −161)。整数に四捨五入。 */
export function basalMetabolicRate(
  sex: Sex,
  age: number,
  heightCm: number,
  weightKg: number,
): number {
  positive(heightCm, "身長(cm)", 300);
  positive(weightKg, "体重(kg)", 700);
  if (!Number.isFinite(age) || age < 0 || age > 130)
    throw new BodyMetricsError("年齢が範囲外です");
  return Math.round(
    10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161),
  );
}

/** 身体活動レベルの係数（目安。ふつう 1.55 など）。差し替え可能 */
export const ACTIVITY: Readonly<
  Record<"low" | "light" | "moderate" | "high", number>
> = { low: 1.2, light: 1.375, moderate: 1.55, high: 1.725 };

export function totalDailyEnergy(
  bmr: number,
  activity: keyof typeof ACTIVITY | number,
): number {
  const f = typeof activity === "number" ? activity : ACTIVITY[activity];
  if (!(f >= 1 && f <= 3) || !(bmr > 0))
    throw new BodyMetricsError("BMR・活動係数が不正です");
  return Math.round(bmr * f);
}

export interface Macros {
  proteinG: number;
  fatG: number;
  carbsG: number;
}

/** エネルギー換算: たんぱく質 4・脂質 9・炭水化物 4 kcal/g */
export function macroEnergy(m: Macros): {
  kcal: number;
  proteinKcal: number;
  fatKcal: number;
  carbsKcal: number;
} {
  for (const [k, v] of Object.entries(m))
    if (!(v >= 0) || !Number.isFinite(v))
      throw new BodyMetricsError(`${k} が不正です`);
  const proteinKcal = m.proteinG * 4;
  const fatKcal = m.fatG * 9;
  const carbsKcal = m.carbsG * 4;
  return {
    kcal: Math.round(proteinKcal + fatKcal + carbsKcal),
    proteinKcal,
    fatKcal,
    carbsKcal,
  };
}

/** PFC 比（エネルギー比 %）。合計 0 なら null */
export function pfcRatio(
  m: Macros,
): { p: number; f: number; c: number } | null {
  const e = macroEnergy(m);
  const total = e.proteinKcal + e.fatKcal + e.carbsKcal;
  if (total === 0) return null;
  const r = (x: number) => Math.round((x / total) * 1000) / 10;
  return { p: r(e.proteinKcal), f: r(e.fatKcal), c: r(e.carbsKcal) };
}

/** 目標エネルギーから PFC の比で各 g を出す（例: P 15%・F 25%・C 60%）。比の合計は 1（100%） */
export function macrosFromRatio(
  kcal: number,
  ratio: { p: number; f: number; c: number },
): Macros {
  if (!(kcal > 0)) throw new BodyMetricsError("kcal は正の数");
  if (Math.abs(ratio.p + ratio.f + ratio.c - 1) > 1e-6)
    throw new BodyMetricsError("比の合計は 1 にしてください");
  return {
    proteinG: Math.round((kcal * ratio.p) / 4),
    fatG: Math.round((kcal * ratio.f) / 9),
    carbsG: Math.round((kcal * ratio.c) / 4),
  };
}
