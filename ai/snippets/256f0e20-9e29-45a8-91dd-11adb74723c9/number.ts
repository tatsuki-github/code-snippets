/**
 * number — 数値操作・フォーマットユーティリティ
 *
 * 外部ライブラリ不要の純粋関数集。
 * Intl.NumberFormat を活用してロケール対応。
 *
 * 収録関数:
 * - formatNumber   : カンマ区切り数値（1,234,567）
 * - formatCurrency : 通貨フォーマット（¥1,234 / $1,234.00）
 * - formatCompact  : コンパクト表示（1.2万 / 1.2M）
 * - formatPercent  : パーセント表示
 * - formatFileSize : ファイルサイズ（1.23 MB）
 * - clamp          : 値を [min, max] に収める
 * - roundTo        : 指定小数点桁数で丸める
 * - lerp           : 線形補間
 * - randomInt      : 整数乱数
 * - isNumeric      : 数値文字列かどうか判定
 * - toOrdinal      : 序数文字列（1st / 2nd / 1位）
 * - sum / avg / median
 */

// ================================================================
// フォーマット
// ================================================================

/**
 * 数値をカンマ区切りで表示する
 *
 * @example
 * formatNumber(1234567);        // "1,234,567"
 * formatNumber(1234.567, 2);    // "1,234.57"
 */
export function formatNumber(value: number, decimals?: number): string {
  return new Intl.NumberFormat("ja-JP", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * 通貨フォーマット
 *
 * @example
 * formatCurrency(1234);         // "¥1,234"
 * formatCurrency(1234, "USD");  // "$1,234.00"
 * formatCurrency(1234, "EUR", "de-DE"); // "1.234,00 €"
 */
export function formatCurrency(
  value: number,
  currency = "JPY",
  locale = currency === "JPY" ? "ja-JP" : "en-US",
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  }).format(value);
}

/**
 * コンパクト表示（日本語: 万/億、英語: K/M/B）
 *
 * @example
 * formatCompact(12345, "ja-JP");  // "1.2万"
 * formatCompact(1234567, "en-US"); // "1.2M"
 */
export function formatCompact(value: number, locale = "ja-JP"): string {
  return new Intl.NumberFormat(locale, { notation: "compact" }).format(value);
}

/**
 * パーセント表示
 *
 * @example
 * formatPercent(0.756);   // "75.6%"
 * formatPercent(0.756, 0); // "76%"
 */
export function formatPercent(value: number, decimals = 1): string {
  return new Intl.NumberFormat("ja-JP", {
    style: "percent",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * ファイルサイズを人間が読みやすい形式にフォーマット
 *
 * @example
 * formatFileSize(1024);        // "1.0 KB"
 * formatFileSize(1536000);     // "1.5 MB"
 * formatFileSize(2 ** 30);     // "1.0 GB"
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(1)} ${units[i]}`;
}

// ================================================================
// 数学ユーティリティ
// ================================================================

/**
 * 値を [min, max] の範囲に収める
 *
 * @example
 * clamp(150, 0, 100); // 100
 * clamp(-5, 0, 100);  // 0
 * clamp(50, 0, 100);  // 50
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 指定した小数点桁数で丸める
 *
 * @example
 * roundTo(3.14159, 2); // 3.14
 * roundTo(1.005, 2);   // 1.01
 */
export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * 線形補間（t=0 で start、t=1 で end）
 *
 * @example
 * lerp(0, 100, 0.5);  // 50
 * lerp(0, 100, 0.25); // 25
 */
export function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * clamp(t, 0, 1);
}

/**
 * 指定範囲の整数乱数を生成する（両端含む）
 *
 * @example
 * randomInt(1, 6); // 1〜6 のいずれか（サイコロ）
 */
export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * 数値文字列かどうかを判定する
 *
 * @example
 * isNumeric("123");   // true
 * isNumeric("12.3");  // true
 * isNumeric("12a");   // false
 * isNumeric("");      // false
 */
export function isNumeric(value: string): boolean {
  if (value.trim() === "") return false;
  return !isNaN(Number(value));
}

// ================================================================
// 序数
// ================================================================

/**
 * 英語の序数文字列を返す（1st / 2nd / 3rd / 4th ...）
 *
 * @example
 * toOrdinal(1); // "1st"
 * toOrdinal(2); // "2nd"
 * toOrdinal(11); // "11th"
 */
export function toOrdinal(n: number): string {
  const abs = Math.abs(n);
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  if (mod10 === 1) return `${n}st`;
  if (mod10 === 2) return `${n}nd`;
  if (mod10 === 3) return `${n}rd`;
  return `${n}th`;
}

// ================================================================
// 統計
// ================================================================

/**
 * 配列の合計を返す（空配列なら 0）
 *
 * @example
 * sum([1, 2, 3, 4]); // 10
 */
export function sum(arr: readonly number[]): number {
  return arr.reduce((acc, n) => acc + n, 0);
}

/**
 * 配列の平均を返す（空配列なら NaN）
 *
 * @example
 * avg([1, 2, 3, 4]); // 2.5
 */
export function avg(arr: readonly number[]): number {
  if (arr.length === 0) return NaN;
  return sum(arr) / arr.length;
}

/**
 * 配列の中央値を返す（空配列なら NaN）
 *
 * @example
 * median([3, 1, 2]); // 2
 * median([4, 1, 2, 3]); // 2.5
 */
export function median(arr: readonly number[]): number {
  if (arr.length === 0) return NaN;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
    : (sorted[mid] ?? 0);
}

// 使用例:
// formatCurrency(12800);           // "¥12,800"
// formatFileSize(1536000);         // "1.5 MB"
// clamp(150, 0, 100);              // 100
// toOrdinal(21);                   // "21st"
// formatCompact(123456789);        // "1.2億"
