/**
 * Asia/Tokyo (+9) calendar helpers for billing month buckets.
 * Copied from admin `jstCalendar.ts` (no cross-package import).
 */

export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function yyyyMmJst(d: Date = new Date()): string {
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  return `${jst.getUTCFullYear()}${String(jst.getUTCMonth() + 1).padStart(2, '0')}`;
}
