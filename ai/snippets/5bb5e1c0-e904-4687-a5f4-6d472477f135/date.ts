/**
 * date — 日付操作ユーティリティ
 *
 * 外部ライブラリ不要（date-fns / dayjs 不使用）の純粋関数集。
 * 日本語ロケール前提の相対表示も含む。
 *
 * 収録関数:
 * - formatDate     : 日付を指定フォーマットで文字列化
 * - parseDate      : 文字列を Date に変換
 * - addDays / addMonths / addYears
 * - diffDays       : 2つの日付の差（日数）
 * - startOfDay / endOfDay / startOfMonth / endOfMonth
 * - isToday / isYesterday / isTomorrow
 * - isBefore / isAfter / isBetween
 * - toRelative     : 相対時間文字列（"3分前"）
 * - dateRange      : 開始〜終了の Date 配列を生成
 * - isLeapYear     : うるう年判定
 */

// ================================================================
// フォーマット
// ================================================================

/** フォーマットトークン: YYYY=年 MM=月 DD=日 HH=時 mm=分 ss=秒 */
export function formatDate(
  date: Date | string | number,
  format = "YYYY-MM-DD",
): string {
  const d = toDate(date);
  return format
    .replace("YYYY", String(d.getFullYear()))
    .replace("MM",   String(d.getMonth() + 1).padStart(2, "0"))
    .replace("DD",   String(d.getDate()).padStart(2, "0"))
    .replace("HH",   String(d.getHours()).padStart(2, "0"))
    .replace("mm",   String(d.getMinutes()).padStart(2, "0"))
    .replace("ss",   String(d.getSeconds()).padStart(2, "0"));
}

/**
 * 文字列を Date に変換する。無効な場合は null を返す。
 *
 * @example
 * parseDate("2024-01-15");      // Date
 * parseDate("2024/01/15");      // Date
 * parseDate("2024-01-15T12:00:00Z"); // Date
 */
export function parseDate(str: string): Date | null {
  // スラッシュ区切りをハイフンに統一（Safari の Date.parse 対策）
  const normalized = str.replace(/\//g, "-");
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

// ================================================================
// 加算
// ================================================================

export function addDays(date: Date | string | number, n: number): Date {
  const d = new Date(toDate(date));
  d.setDate(d.getDate() + n);
  return d;
}

export function addMonths(date: Date | string | number, n: number): Date {
  const d = new Date(toDate(date));
  d.setMonth(d.getMonth() + n);
  return d;
}

export function addYears(date: Date | string | number, n: number): Date {
  const d = new Date(toDate(date));
  d.setFullYear(d.getFullYear() + n);
  return d;
}

export function addHours(date: Date | string | number, n: number): Date {
  const d = new Date(toDate(date));
  d.setHours(d.getHours() + n);
  return d;
}

// ================================================================
// 差分
// ================================================================

/**
 * 2つの日付の差を日数で返す（a - b、小数切り捨て）
 *
 * @example
 * diffDays(new Date("2024-01-10"), new Date("2024-01-01")); // 9
 */
export function diffDays(a: Date | string | number, b: Date | string | number): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.floor((toDate(a).getTime() - toDate(b).getTime()) / msPerDay);
}

export function diffHours(a: Date | string | number, b: Date | string | number): number {
  return Math.floor((toDate(a).getTime() - toDate(b).getTime()) / (1000 * 60 * 60));
}

export function diffMinutes(a: Date | string | number, b: Date | string | number): number {
  return Math.floor((toDate(a).getTime() - toDate(b).getTime()) / (1000 * 60));
}

// ================================================================
// 境界値
// ================================================================

export function startOfDay(date: Date | string | number): Date {
  const d = new Date(toDate(date));
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(date: Date | string | number): Date {
  const d = new Date(toDate(date));
  d.setHours(23, 59, 59, 999);
  return d;
}

export function startOfMonth(date: Date | string | number): Date {
  const d = new Date(toDate(date));
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfMonth(date: Date | string | number): Date {
  const d = new Date(toDate(date));
  d.setMonth(d.getMonth() + 1, 0);
  d.setHours(23, 59, 59, 999);
  return d;
}

export function startOfWeek(date: Date | string | number, weekStartsOn: 0 | 1 = 1): Date {
  const d = new Date(toDate(date));
  const day = d.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

// ================================================================
// 判定
// ================================================================

export function isToday(date: Date | string | number): boolean {
  return isSameDay(toDate(date), new Date());
}

export function isYesterday(date: Date | string | number): boolean {
  return isSameDay(toDate(date), addDays(new Date(), -1));
}

export function isTomorrow(date: Date | string | number): boolean {
  return isSameDay(toDate(date), addDays(new Date(), 1));
}

export function isSameDay(a: Date | string | number, b: Date | string | number): boolean {
  const da = toDate(a);
  const db = toDate(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

export function isBefore(a: Date | string | number, b: Date | string | number): boolean {
  return toDate(a).getTime() < toDate(b).getTime();
}

export function isAfter(a: Date | string | number, b: Date | string | number): boolean {
  return toDate(a).getTime() > toDate(b).getTime();
}

export function isBetween(
  date: Date | string | number,
  start: Date | string | number,
  end: Date | string | number,
): boolean {
  const t = toDate(date).getTime();
  return t >= toDate(start).getTime() && t <= toDate(end).getTime();
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// ================================================================
// 相対表示（日本語）
// ================================================================

/**
 * 指定日時から現在までの相対時間を日本語で返す
 *
 * @example
 * toRelative(new Date(Date.now() - 3 * 60 * 1000)); // "3分前"
 * toRelative(new Date(Date.now() - 2 * 60 * 60 * 1000)); // "2時間前"
 * toRelative(new Date("2020-01-01")); // "4年前"
 */
export function toRelative(date: Date | string | number, now = new Date()): string {
  const diffMs = now.getTime() - toDate(date).getTime();
  const abs = Math.abs(diffMs);
  const suffix = diffMs >= 0 ? "前" : "後";

  if (abs < 60_000) return "たった今";
  if (abs < 3_600_000) return `${Math.floor(abs / 60_000)}分${suffix}`;
  if (abs < 86_400_000) return `${Math.floor(abs / 3_600_000)}時間${suffix}`;
  if (abs < 2_592_000_000) return `${Math.floor(abs / 86_400_000)}日${suffix}`;
  if (abs < 31_536_000_000) return `${Math.floor(abs / 2_592_000_000)}ヶ月${suffix}`;
  return `${Math.floor(abs / 31_536_000_000)}年${suffix}`;
}

// ================================================================
// 範囲生成
// ================================================================

/**
 * 開始日から終了日までの Date 配列を生成する（両端含む）
 *
 * @example
 * dateRange(new Date("2024-01-01"), new Date("2024-01-03"));
 * // [2024-01-01, 2024-01-02, 2024-01-03]
 */
export function dateRange(
  start: Date | string | number,
  end: Date | string | number,
): Date[] {
  const result: Date[] = [];
  const current = startOfDay(start);
  const last = startOfDay(end);
  while (current.getTime() <= last.getTime()) {
    result.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }
  return result;
}

// ================================================================
// 内部ユーティリティ
// ================================================================

function toDate(d: Date | string | number): Date {
  if (d instanceof Date) return d;
  return new Date(d);
}

// 使用例:
// formatDate(new Date(), "YYYY年MM月DD日");  // "2024年01月15日"
// addDays(new Date("2024-01-31"), 1);        // 2024-02-01
// toRelative(new Date(Date.now() - 5 * 60_000)); // "5分前"
// dateRange("2024-01-01", "2024-01-07").length; // 7
