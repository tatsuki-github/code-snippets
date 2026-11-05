const DEFAULT_HOURS = 1;
const MAX_HOURS = 744;

/** 絶対期間の最大幅（時間指定の上限と同じ 744 時間 / 31日） */
export const MAX_FUNCTION_LOGS_RANGE_MS = MAX_HOURS * 60 * 60 * 1000;

/**
 * Function Logs のクエリ時間窓（時間）。1〜744 の範囲に収め、不正時は既定値。
 */
export function resolveFunctionLogsHours(
  hoursParam: string | undefined,
  defaultHours: number = DEFAULT_HOURS,
  maxHours: number = MAX_HOURS
): number {
  if (!hoursParam) return defaultHours;
  const parsed = parseInt(hoursParam, 10);
  if (Number.isNaN(parsed) || parsed <= 0 || parsed > maxHours) {
    return defaultHours;
  }
  return parsed;
}

export type FunctionLogsTimeRange = {
  mode: 'relative' | 'absolute';
  startIso: string;
  endIso: string;
  label: string;
  /** relative 時のみ。absolute 時は期間長から概算 */
  requestedHours: number;
};

export type ResolveFunctionLogsTimeRangeResult =
  | { ok: true; range: FunctionLogsTimeRange }
  | { ok: false; error: string };

function parseIsoInstant(value: string | undefined): Date | null {
  if (!value?.trim()) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function formatRangeLabel(start: Date, end: Date): string {
  const fmt = (d: Date) =>
    d.toLocaleString('ja-JP', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Tokyo',
    });
  return `${fmt(start)} 〜 ${fmt(end)}`;
}

/**
 * hours（相対）または start/end（絶対 ISO）からクエリ時間窓を解決する。
 * start/end が両方ある場合は絶対期間を優先。片方だけの場合はエラー。
 */
export function resolveFunctionLogsTimeRange(params: {
  hours?: string;
  start?: string;
  end?: string;
  nowMs?: number;
}): ResolveFunctionLogsTimeRangeResult {
  const nowMs = params.nowMs ?? Date.now();
  const hasStart = Boolean(params.start?.trim());
  const hasEnd = Boolean(params.end?.trim());

  if (hasStart !== hasEnd) {
    return { ok: false, error: '開始日時と終了日時は両方指定してください' };
  }

  if (hasStart && hasEnd) {
    const start = parseIsoInstant(params.start);
    const end = parseIsoInstant(params.end);
    if (!start || !end) {
      return { ok: false, error: '開始日時または終了日時の形式が不正です' };
    }
    if (end.getTime() <= start.getTime()) {
      return { ok: false, error: '終了日時は開始日時より後にしてください' };
    }
    const spanMs = end.getTime() - start.getTime();
    if (spanMs > MAX_FUNCTION_LOGS_RANGE_MS) {
      return {
        ok: false,
        error: `指定できる期間は最大 ${MAX_HOURS} 時間（31日）です`,
      };
    }
    const requestedHours = Math.max(1, Math.ceil(spanMs / (60 * 60 * 1000)));
    return {
      ok: true,
      range: {
        mode: 'absolute',
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        label: formatRangeLabel(start, end),
        requestedHours,
      },
    };
  }

  const hours = resolveFunctionLogsHours(params.hours);
  const endIso = new Date(nowMs).toISOString();
  const startIso = new Date(nowMs - hours * 60 * 60 * 1000).toISOString();
  return {
    ok: true,
    range: {
      mode: 'relative',
      startIso,
      endIso,
      label: `直近${hours}時間`,
      requestedHours: hours,
    },
  };
}
