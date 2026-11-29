// メンテナンス時間帯の管理: 予定された（単発・毎週）メンテナンスから、現在の状態（なし・予告中・実施中）、
// 次の予定、お知らせバナーの文面（残り時間つき）、予定どうしの重なりを求める。自己完結（外部依存なし）。時刻はミリ秒。

export interface OneTimeWindow {
  kind: "once";
  id: string;
  title: string;
  start: number;
  end: number;
}

export interface WeeklyWindow {
  kind: "weekly";
  id: string;
  title: string;
  /** 曜日（0=日 … 6=土）。timezoneOffsetMinutes で指定した時刻での曜日 */
  weekday: number;
  /** 開始時刻（0〜1439 分。その曜日の 0 時からの分） */
  startMinute: number;
  durationMinutes: number;
}

export type MaintenanceWindow = OneTimeWindow | WeeklyWindow;

export interface Occurrence {
  id: string;
  title: string;
  start: number;
  end: number;
}

export interface StatusOptions {
  /** 現在時刻（ミリ秒） */
  now: number;
  /** UTC からの時差（分。日本は 540）。毎週の予定の曜日と時刻の基準 */
  timezoneOffsetMinutes?: number;
  /** 事前に告知を始める時間（ミリ秒。既定 24 時間） */
  noticeBeforeMs?: number;
}

export type Status =
  | { state: "none" }
  | { state: "upcoming"; next: Occurrence; startsInMs: number }
  | { state: "active"; current: Occurrence; endsInMs: number };

export class MaintenanceError extends Error {}

const MIN = 60_000;
const DAY = 86_400_000;

function validate(w: MaintenanceWindow): void {
  if (w.kind === "once") {
    if (!(w.end > w.start))
      throw new MaintenanceError(`終了は開始より後にしてください: ${w.id}`);
  } else {
    if (!Number.isInteger(w.weekday) || w.weekday < 0 || w.weekday > 6)
      throw new MaintenanceError(`weekday は 0〜6: ${w.id}`);
    if (
      !(w.startMinute >= 0 && w.startMinute < 1440) ||
      !(w.durationMinutes > 0)
    )
      throw new MaintenanceError(`時刻・長さが不正です: ${w.id}`);
  }
}

/** [from, to) の間に始まる（または重なる）実施を、開始が早い順に展開する */
export function occurrences(
  windows: readonly MaintenanceWindow[],
  from: number,
  to: number,
  timezoneOffsetMinutes = 0,
): Occurrence[] {
  if (!(to > from)) throw new MaintenanceError("to は from より後");
  const out: Occurrence[] = [];
  for (const w of windows) {
    validate(w);
    if (w.kind === "once") {
      if (w.end > from && w.start < to)
        out.push({ id: w.id, title: w.title, start: w.start, end: w.end });
    } else {
      const off = timezoneOffsetMinutes * MIN;
      // 現地の日付に直し、from の 1 日前から to までの各日を調べる
      const firstLocalDay = Math.floor((from + off) / DAY) - 1;
      const lastLocalDay = Math.floor((to + off) / DAY);
      for (let d = firstLocalDay; d <= lastLocalDay; d++) {
        const weekday = (((d + 4) % 7) + 7) % 7; // 1970-01-01 は木曜（4）
        if (weekday !== w.weekday) continue;
        const start = d * DAY + w.startMinute * MIN - off;
        const end = start + w.durationMinutes * MIN;
        if (end > from && start < to)
          out.push({ id: w.id, title: w.title, start, end });
      }
    }
  }
  return out.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}

/** 現在の状態: 実施中 → 告知期間内の次の予定（予告中） → なし */
export function maintenanceStatus(
  windows: readonly MaintenanceWindow[],
  opts: StatusOptions,
): Status {
  const notice = opts.noticeBeforeMs ?? DAY;
  const horizon = opts.now + Math.max(notice, 8 * DAY);
  const occ = occurrences(
    windows,
    opts.now,
    horizon,
    opts.timezoneOffsetMinutes ?? 0,
  );
  const current = occ.find((o) => o.start <= opts.now && opts.now < o.end);
  if (current)
    return { state: "active", current, endsInMs: current.end - opts.now };
  const next = occ.find((o) => o.start > opts.now);
  if (next && next.start - opts.now <= notice)
    return { state: "upcoming", next, startsInMs: next.start - opts.now };
  return { state: "none" };
}

/** 残り時間の表示（例: 「2 時間 5 分」「45 分」「1 日 3 時間」） */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / MIN));
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  const parts: string[] = [];
  if (d) parts.push(`${d} 日`);
  if (h) parts.push(`${h} 時間`);
  if (m && !d) parts.push(`${m} 分`);
  return parts.length ? parts.join(" ") : "1 分未満";
}

/** お知らせバナーの文面（なければ null） */
export function bannerText(
  status: Status,
  timezoneOffsetMinutes = 0,
): string | null {
  const fmt = (t: number) => {
    const d = new Date(t + timezoneOffsetMinutes * MIN);
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  };
  if (status.state === "active")
    return `メンテナンス中です（${status.current.title}）。あと ${formatDuration(status.endsInMs)} で終了予定です。`;
  if (status.state === "upcoming")
    return `${fmt(status.next.start)} 〜 ${fmt(status.next.end)} にメンテナンスを行います（${status.next.title}）。開始まであと ${formatDuration(status.startsInMs)}。`;
  return null;
}

/** 重なっている予定の組（開始が早い順に隣り合うものだけでなく、全組合せ）を返す */
export function findOverlaps(
  occ: readonly Occurrence[],
): [Occurrence, Occurrence][] {
  const sorted = [...occ].sort((a, b) => a.start - b.start);
  const out: [Occurrence, Occurrence][] = [];
  for (let i = 0; i < sorted.length; i++)
    for (
      let j = i + 1;
      j < sorted.length && sorted[j]!.start < sorted[i]!.end;
      j++
    )
      out.push([sorted[i]!, sorted[j]!]);
  return out;
}
