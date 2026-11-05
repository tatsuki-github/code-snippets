/**
 * format — 日付・数値・文字列のフォーマットユーティリティ
 *
 * 設計原則（Effective TypeScript 項目35）:
 * - string をそのまま返さず、意図が明確な型に変換
 * - Intl API を使ったロケール対応フォーマット
 */

// ================================================================
// 日付フォーマット
// ================================================================

type DateLike = Date | string | number;

function toDate(value: DateLike): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * 日付を「YYYY/MM/DD」形式にフォーマット
 */
export function formatDate(
  value: DateLike,
  locale = "ja-JP"
): string {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(toDate(value));
}

/**
 * 日付を「YYYY/MM/DD HH:mm」形式にフォーマット
 */
export function formatDateTime(
  value: DateLike,
  locale = "ja-JP"
): string {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(toDate(value));
}

/**
 * 相対時間（〜前、〜後）を返す
 * @example formatRelativeTime(new Date(Date.now() - 60000)) → "1分前"
 */
export function formatRelativeTime(value: DateLike, locale = "ja-JP"): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const diffMs = toDate(value).getTime() - Date.now();
  const diffSec = Math.round(diffMs / 1000);
  const diffMin = Math.round(diffMs / 60_000);
  const diffHr = Math.round(diffMs / 3_600_000);
  const diffDay = Math.round(diffMs / 86_400_000);

  if (Math.abs(diffSec) < 60) return rtf.format(diffSec, "second");
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  if (Math.abs(diffHr) < 24) return rtf.format(diffHr, "hour");
  return rtf.format(diffDay, "day");
}

// ================================================================
// 数値フォーマット
// ================================================================

/**
 * 数値をロケール対応でフォーマット（カンマ区切り）
 */
export function formatNumber(
  value: number,
  locale = "ja-JP",
  options?: Intl.NumberFormatOptions
): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

/**
 * 通貨フォーマット
 */
export function formatCurrency(
  value: number,
  currency = "JPY",
  locale = "ja-JP"
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
  }).format(value);
}

/**
 * コンパクト表記（1万、100万など）
 */
export function formatCompact(value: number, locale = "ja-JP"): string {
  return new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

/**
 * パーセント表記
 */
export function formatPercent(value: number, locale = "ja-JP"): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value);
}

// ================================================================
// 文字列ユーティリティ
// ================================================================

/**
 * 文字列を指定文字数で省略する
 */
export function truncate(str: string, maxLength: number, ellipsis = "…"): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength) + ellipsis;
}

/**
 * kebab-case → camelCase 変換
 */
export function toCamelCase(str: string): string {
  return str.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

/**
 * camelCase → kebab-case 変換
 */
export function toKebabCase(str: string): string {
  return str
    .replace(/([A-Z])/g, "-$1")
    .toLowerCase()
    .replace(/^-/, "");
}

/**
 * 先頭を大文字にする
 */
export function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * バイト数をヒューマンリーダブルなサイズに変換
 */
export function formatFileSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }
  const value = unitIndex === 0 ? size : Math.round(size * 10) / 10;
  return `${value} ${units[unitIndex]}`;
}

// ================================================================
// 使用例
// ================================================================

/*
formatDate(new Date())                    // "2026/03/01"
formatDateTime(new Date())                // "2026/03/01 12:00"
formatRelativeTime(new Date(Date.now() - 60000))  // "1分前"
formatNumber(1234567)                     // "1,234,567"
formatCurrency(1980)                      // "¥1,980"
formatCompact(12345)                      // "1.2万"
formatPercent(0.756)                      // "75.6%"
truncate("長いタイトルのテキスト", 10)     // "長いタイトルの…"
formatFileSize(1_500_000)                 // "1.4 MB"
*/
