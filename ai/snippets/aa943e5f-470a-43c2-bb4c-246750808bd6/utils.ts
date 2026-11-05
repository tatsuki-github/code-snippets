/**
 * 共通ユーティリティ
 *
 * Effective TypeScript:
 * - never 型で網羅性チェック（項目59）
 */

/** switch の default で使用し、新しいバリアント追加時にコンパイルエラーを検出する */
export function assertUnreachable(x: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(x)}`);
}

/** 数値を指定の小数点以下桁数で丸める */
export function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * 数値が有限の正の値かを検証する（review B-3: 境界値攻撃の防御）
 * NaN, Infinity, 負数, 0 を弾く
 */
export function isPositiveFinite(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

/**
 * 数値が有限の非負値かを検証する
 * NaN, Infinity, 負数を弾く（0 は許容）
 */
export function isNonNegativeFinite(n: number): boolean {
  return Number.isFinite(n) && n >= 0;
}

/** クラス名を結合するシンプルなユーティリティ */
export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}
