/**
 * Asia/Tokyo (+9) calendar helpers for billing month buckets.
 * `YYYYMM` labels mean JST wall-calendar months (same basis as grant `localTime`).
 */

export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function yyyyMmJst(d: Date = new Date()): string {
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  return `${jst.getUTCFullYear()}${String(jst.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Calendar month immediately before `yearMonth` (`YYYYMM`). */
export function previousYearMonthFromYm(yearMonth: string): string {
  const y = Number(yearMonth.slice(0, 4));
  const m = Number(yearMonth.slice(4, 6));
  if (m <= 1) return `${y - 1}12`;
  return `${y}${String(m - 1).padStart(2, '0')}`;
}

export function startOfJstMonthFromYearMonth(yearMonth: string): Date {
  const y = Number(yearMonth.slice(0, 4));
  const m = Number(yearMonth.slice(4, 6));
  return new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0) - JST_OFFSET_MS);
}

/** First instant of the JST month after `yearMonth` (exclusive end for hourly merge loops). */
export function startOfJstMonthAfterYearMonth(yearMonth: string): Date {
  const y = Number(yearMonth.slice(0, 4));
  const m = Number(yearMonth.slice(4, 6));
  return new Date(Date.UTC(y, m, 1, 0, 0, 0, 0) - JST_OFFSET_MS);
}

export function endOfJstMonthFromYearMonth(yearMonth: string): Date {
  return new Date(startOfJstMonthAfterYearMonth(yearMonth).getTime() - 1);
}

export function startOfJstMonthIsoFromYearMonth(yearMonth: string): string {
  return startOfJstMonthFromYearMonth(yearMonth).toISOString();
}

export function endOfJstMonthIsoFromYearMonth(yearMonth: string): string {
  return endOfJstMonthFromYearMonth(yearMonth).toISOString();
}

/** Start of the last JST hour in `yearMonth` (e.g. May 31 23:00 JST). */
export function lastHourStartOfJstMonth(yearMonth: string): Date {
  return new Date(startOfJstMonthAfterYearMonth(yearMonth).getTime() - 60 * 60 * 1000);
}

export function isJstYearMonthCurrent(yearMonth: string, now: Date = new Date()): boolean {
  const ym = String(yearMonth || '').trim();
  if (!/^\d{6}$/.test(ym)) return false;
  return ym === yyyyMmJst(now);
}

export function floorToJstHour(d: Date = new Date()): Date {
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  const flooredJst = Date.UTC(
    jst.getUTCFullYear(),
    jst.getUTCMonth(),
    jst.getUTCDate(),
    jst.getUTCHours(),
    0,
    0,
    0
  );
  return new Date(flooredJst - JST_OFFSET_MS);
}

export function yearMonthJstFromIso(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return yyyyMmJst(d);
}

/** JST calendar date `YYYY-MM-DD` for a UTC ISO timestamp. */
export function isoDateJst(isoTs: string): string {
  const d = new Date(isoTs);
  if (Number.isNaN(d.getTime())) return isoTs.slice(0, 10);
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** JST calendar `MM-DD` for an instant (matches billings CSV 日付). */
export function isoMmDdJst(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  return `${m}-${day}`;
}

/** Number of calendar days in JST month `YYYYMM`. */
export function daysInJstMonth(yearMonth: string): number {
  const y = Number(yearMonth.slice(0, 4));
  const m = Number(yearMonth.slice(4, 6));
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function jstUtcParts(now: Date): { year: number; month: number; day: number } {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  return {
    year: jst.getUTCFullYear(),
    month: jst.getUTCMonth() + 1,
    day: jst.getUTCDate(),
  };
}

/** First calendar day of the current JST month (day-1 retry after last-day pre-create). */
export function isFirstJstCalendarDay(now: Date = new Date()): boolean {
  return jstUtcParts(now).day === 1;
}

/** Last calendar day of the current JST month (pre-create next-month snaps). */
export function isLastJstCalendarDay(now: Date = new Date()): boolean {
  const parts = jstUtcParts(now);
  const ym = `${parts.year}${String(parts.month).padStart(2, '0')}`;
  return parts.day === daysInJstMonth(ym);
}

/** Previous JST calendar month as `YYYYMM`. */
export function lastMonthPeriodJst(now: Date = new Date()): string {
  return previousYearMonthFromYm(yyyyMmJst(now));
}
