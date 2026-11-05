/**
 * Asia/Tokyo (+9) calendar helpers for billing month buckets.
 * Copied from admin `jstCalendar.ts` (no cross-package import).
 */

export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function yyyyMmJst(d: Date = new Date()): string {
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  return `${jst.getUTCFullYear()}${String(jst.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function startOfJstMonthFromYearMonth(yearMonth: string): Date {
  const y = Number(yearMonth.slice(0, 4));
  const m = Number(yearMonth.slice(4, 6));
  return new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0) - JST_OFFSET_MS);
}

/** First instant of JST month for YYYYMM (ISO), matches Admin billingEvents. */
export function startOfJstMonthIsoFromYearMonth(yearMonth: string): string {
  return startOfJstMonthFromYearMonth(yearMonth).toISOString();
}
