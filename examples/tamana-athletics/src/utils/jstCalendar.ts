// 出典: code-snippets MCP「JST calendar helpers」(id e83f85c0-9c58-480e-b815-edf3eacd9a69 rev3) をそのまま配置。
/**
 * Asia/Tokyo (+9) calendar helpers for Console 請求 month / today.
 * Same +9 offset math as Admin `jstCalendar.ts` (no Intl month math).
 */

export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function jstDateParts(d: Date = new Date()): { year: number; month: number; day: number } {
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  return {
    year: jst.getUTCFullYear(),
    month: jst.getUTCMonth() + 1,
    day: jst.getUTCDate(),
  };
}

export function yyyyMmJst(d: Date = new Date()): string {
  const { year, month } = jstDateParts(d);
  return `${year}${String(month).padStart(2, '0')}`;
}

export function jstYmdParts(d: Date = new Date()): { year: number; month: number; day: number } {
  return jstDateParts(d);
}

export function isCurrentJstMonth(year: number, month: number, now: Date = new Date()): boolean {
  const p = jstDateParts(now);
  return p.year === year && p.month === month;
}

/** Format an instant as JST `YYYY/MM/DD HH:00` (hour floored display). */
export function formatJstStatusTimestamp(iso: string | null, now: Date = new Date()): string {
  const d = iso ? new Date(iso) : now;
  if (Number.isNaN(d.getTime())) return iso || '';
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  const h = String(jst.getUTCHours()).padStart(2, '0');
  return `${y}/${m}/${day} ${h}:00`;
}

/** Format an instant as JST `YYYY/MM/DD`. */
export function formatJstDate(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const jst = new Date(d.getTime() + JST_OFFSET_MS);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}/${m}/${day}`;
}
