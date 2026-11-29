// レシピの分量換算: 人数に合わせて材料を拡大・縮小し、大さじ・小さじ・カップ（日本の計量: 15ml・5ml・200ml）と
// ml・g の表示に整える。「少々」「適量」は増減させず、調味料は比例させない選択もできる。自己完結（外部依存なし）。

export type Unit =
  "g" | "ml" | "個" | "本" | "枚" | "大さじ" | "小さじ" | "カップ";

export interface Ingredient {
  name: string;
  /** 数量。null は「少々」「適量」など（増減させない） */
  amount: number | null;
  unit: Unit | string;
  /** 調味料として扱う（比例ではなく、べき乗でゆるやかに増減させる） */
  seasoning?: boolean;
}

export interface ScaleOptions {
  /** 調味料の増減の指数（1 = 比例、0.8 = 倍にしても 1.74 倍。既定 1） */
  seasoningExponent?: number;
}

export class RecipeError extends Error {}

/** 日本の標準の計量: 大さじ 15ml・小さじ 5ml・1 カップ 200ml */
export const ML_PER: Readonly<Record<"大さじ" | "小さじ" | "カップ", number>> =
  { 大さじ: 15, 小さじ: 5, カップ: 200 };

const FRACTIONS: readonly [number, string][] = [
  [0, ""],
  [1 / 4, "1/4"],
  [1 / 3, "1/3"],
  [1 / 2, "1/2"],
  [2 / 3, "2/3"],
  [3 / 4, "3/4"],
];

/** 小数を、料理で読みやすい分数（1/4・1/3・1/2・2/3・3/4）に近い形へ。例: 1.5 → "1 1/2"、0.33 → "1/3" */
export function formatAmount(n: number): string {
  if (!Number.isFinite(n) || n < 0)
    throw new RecipeError("数量は 0 以上の数値");
  let whole = Math.floor(n);
  const frac = n - whole;
  let best: [number, string] = [1, "1"];
  let bestDiff = Math.abs(frac - 1);
  for (const f of FRACTIONS) {
    const d = Math.abs(frac - f[0]);
    if (d < bestDiff) {
      best = f;
      bestDiff = d;
    }
  }
  if (best[1] === "1") {
    whole += 1;
    best = [0, ""];
  }
  if (whole === 0 && best[1] === "") return "0";
  return [whole > 0 ? String(whole) : "", best[1]].filter(Boolean).join(" ");
}

/** g・ml は整数に、個数などは分数に整える */
function pretty(amount: number, unit: string): string {
  if (unit === "g" || unit === "ml")
    return String(
      amount >= 10 ? Math.round(amount) : Math.round(amount * 10) / 10,
    );
  return formatAmount(amount);
}

export interface ScaledIngredient extends Ingredient {
  /** 表示用（例: "1 1/2 大さじ"・"少々"） */
  display: string;
}

export function scaleRecipe(
  ingredients: readonly Ingredient[],
  fromServings: number,
  toServings: number,
  opts: ScaleOptions = {},
): ScaledIngredient[] {
  if (!(fromServings > 0) || !(toServings > 0))
    throw new RecipeError("人数は正の数");
  const factor = toServings / fromServings;
  const exp = opts.seasoningExponent ?? 1;
  if (!(exp > 0 && exp <= 1))
    throw new RecipeError("seasoningExponent は 0 より大きく 1 以下");
  return ingredients.map((ing) => {
    if (ing.amount === null)
      return { ...ing, display: `${ing.name} ${ing.unit}`.trim() };
    if (!(ing.amount >= 0))
      throw new RecipeError(`数量が不正です: ${ing.name}`);
    const f = ing.seasoning ? factor ** exp : factor;
    const amount = ing.amount * f;
    return {
      ...ing,
      amount,
      display: `${ing.name} ${pretty(amount, ing.unit)}${ing.unit}`,
    };
  });
}

/** ml を、大さじ・小さじ・カップのうち読みやすい単位に直す（200ml 以上はカップ、15ml 以上は大さじ、それ以外は小さじ） */
export function mlToSpoon(ml: number): {
  amount: number;
  unit: "カップ" | "大さじ" | "小さじ";
  display: string;
} {
  if (!(ml >= 0)) throw new RecipeError("ml は 0 以上");
  const unit = ml >= 200 ? "カップ" : ml >= 15 ? "大さじ" : "小さじ";
  const amount = ml / ML_PER[unit];
  return { amount, unit, display: `${unit}${formatAmount(amount)}` };
}

/** 単位間の換算（体積）: 大さじ・小さじ・カップ・ml の相互変換 */
export function convertVolume(
  amount: number,
  from: "ml" | keyof typeof ML_PER,
  to: "ml" | keyof typeof ML_PER,
): number {
  if (!(amount >= 0)) throw new RecipeError("数量は 0 以上");
  const ml = from === "ml" ? amount : amount * ML_PER[from];
  return to === "ml" ? ml : ml / ML_PER[to];
}

/** 体積を重さに（食材の比重 g/ml を渡す。例: 水 1、サラダ油 0.92、砂糖（上白糖）0.6、塩 1.2） */
export function volumeToGrams(ml: number, densityGPerMl: number): number {
  if (!(ml >= 0) || !(densityGPerMl > 0))
    throw new RecipeError("体積・比重が不正です");
  return Math.round(ml * densityGPerMl * 10) / 10;
}
