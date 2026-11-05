/**
 * Asia/Tokyo (+9) calendar helpers for billing month buckets.
 * Copied from admin `jstCalendar.ts` (no cross-package import).
 */

export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function yyyyMmJst(d: Date = new Date()): string {
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  return `${jst.getUTCFullYear()}${String(jst.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Inclusive start / exclusive end of a JST calendar month, as UTC ISO strings. */
export function jstMonthUtcRange(periodYm: string): { startIso: string; endIso: string } | null {
  if (!/^\d{6}$/.test(periodYm)) return null;
  const y = Number(periodYm.slice(0, 4));
  const m = Number(periodYm.slice(4, 6));
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null;
  const startMs = Date.UTC(y, m - 1, 1) - JST_OFFSET_MS;
  const endMs = Date.UTC(y, m, 1) - JST_OFFSET_MS;
  return { startIso: new Date(startMs).toISOString(), endIso: new Date(endMs).toISOString() };
}
