/** URL / API time-range helpers (ADR 044). Dates are YYYY-MM-DD (UTC day). */

export type TimeRangeParams = {
  since?: string;
  until?: string;
};

export type TimeRangePreset = '' | '7d' | '30d' | '90d' | 'custom';

export function utcDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Inclusive N-day window ending today (UTC). */
export function rangeForPreset(
  preset: '7d' | '30d' | '90d',
  now: Date = new Date(),
): TimeRangeParams {
  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return {
    since: utcDateString(start),
    until: utcDateString(end),
  };
}

export function readTimeRangeParams(params: URLSearchParams): TimeRangeParams {
  const since = params.get('since')?.trim() || undefined;
  const until = params.get('until')?.trim() || undefined;
  return {
    ...(since ? { since } : {}),
    ...(until ? { until } : {}),
  };
}

export function applyTimeRangeParams(
  params: URLSearchParams,
  range: TimeRangeParams | undefined,
): void {
  if (!range) return;
  if (range.since) params.set('since', range.since);
  else params.delete('since');
  if (range.until) params.set('until', range.until);
  else params.delete('until');
}

export function inferPreset(range: TimeRangeParams): TimeRangePreset {
  if (!range.since && !range.until) return '';
  const today = utcDateString();
  for (const preset of ['7d', '30d', '90d'] as const) {
    const expected = rangeForPreset(preset);
    if (range.since === expected.since && (range.until ?? today) === expected.until) {
      return preset;
    }
  }
  return 'custom';
}
