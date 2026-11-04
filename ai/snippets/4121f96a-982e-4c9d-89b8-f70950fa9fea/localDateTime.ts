const DATETIME_RE = /^(\d{4})[/-](\d{2})[/-](\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateInput(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export type LocalDateTimeParts = {
  y: number;
  m: number;
  d: number;
  h: number;
  min: number;
  hasTime: boolean;
};

export function parseLocalDateTime(value: string): LocalDateTimeParts | null {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  const match = trimmed.match(DATETIME_RE);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const hasTime = match[4] != null && match[5] != null;
  const h = hasTime ? Number(match[4]) : 0;
  const min = hasTime ? Number(match[5]) : 0;
  if (h > 23 || min > 59) return null;
  const dt = new Date(y, m - 1, d, h, min, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return { y, m, d, h, min, hasTime };
}

export function formatLocalDateTime(d: Date): string {
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
