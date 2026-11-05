/** ISO / locale 混在の message.timestamp をミリ秒に正規化する */
export function parseMessageTimestampMs(timestamp: string | undefined): number {
  if (!timestamp) return Number.NaN;
  const s = timestamp.trim();
  if (!s) return Number.NaN;

  const direct = new Date(s);
  if (!Number.isNaN(direct.getTime())) return direct.getTime();

  const m = s.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/,
  );
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const hour = m[4] != null ? Number(m[4]) : 0;
    const minute = m[5] != null ? Number(m[5]) : 0;
    const second = m[6] != null ? Number(m[6]) : 0;
    const d = new Date(year, month - 1, day, hour, minute, second);
    if (
      d.getFullYear() === year &&
      d.getMonth() === month - 1 &&
      d.getDate() === day &&
      d.getHours() === hour &&
      d.getMinutes() === minute &&
      d.getSeconds() === second
    ) {
      return d.getTime();
    }
  }

  const normalized = s.replace(/\//g, '-').replace(' ', 'T');
  const fallback = new Date(normalized);
  if (!Number.isNaN(fallback.getTime())) return fallback.getTime();

  return Number.NaN;
}

export function messageTimestampSortKey(timestamp: string | undefined): number {
  const ms = parseMessageTimestampMs(timestamp);
  return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
}

export function normalizeTimestampStringToIsoCandidate(ts: string): string | null {
  const ms = parseMessageTimestampMs(ts);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}
