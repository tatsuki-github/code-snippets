/**
 * WeekSchedule — 時間軸に予定を並べる日表示 DayView・週表示 WeekView と、日ごとの予定一覧 AgendaView
 *
 * 設計参考: Mantine Schedule（DayView / WeekView / AgendaView）, FullCalendar timeGridWeek / listWeek
 * - 予定は "YYYY-MM-DDTHH:mm" の文字列で扱う（タイムゾーンで日がずれない）。日をまたぐ予定は各日の範囲に切って出す
 * - 時間が重なる予定は横に列を分ける。重なりの塊ごとに、空いている一番左の列へ詰める（layoutOverlaps は純粋関数で export）
 * - 今日の列に現在時刻の赤い線を引く。時刻は now で渡すか、描画後に端末の時計から取り 1 分ごとに更新（SSR 安全）
 * - 前・次・今日で日 / 週を移る。各日の列は role="group"、予定はボタン（aria-label に時刻とタイトル）で onEventClick
 */

import { useEffect, useState } from "react";

export interface ScheduleEvent {
  id: string;
  title: string;
  /** "YYYY-MM-DDTHH:mm" */
  start: string;
  /** "YYYY-MM-DDTHH:mm"（start より後） */
  end: string;
  color?: "blue" | "green" | "amber" | "red" | "violet" | "slate";
  location?: string;
}

const COLOR = {
  blue: "border-blue-500 bg-blue-50 text-blue-900 hover:bg-blue-100",
  green:
    "border-emerald-500 bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
  amber: "border-amber-500 bg-amber-50 text-amber-900 hover:bg-amber-100",
  red: "border-red-500 bg-red-50 text-red-900 hover:bg-red-100",
  violet: "border-violet-500 bg-violet-50 text-violet-900 hover:bg-violet-100",
  slate: "border-slate-500 bg-slate-100 text-slate-900 hover:bg-slate-200",
} as const;

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDate = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const shiftDate = (s: string, days: number) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + days);
  return ymd(d);
};
const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const dayLabel = (s: string) =>
  `${Number(s.slice(5, 7))}月${Number(s.slice(8, 10))}日（${WEEK[parseDate(s).getDay()]}）`;
const hm = (min: number) =>
  `${pad(Math.floor(min / 60))}:${pad(Math.round(min % 60))}`;

/** "HH:mm" または "YYYY-MM-DDTHH:mm" の時刻部分を 0 時からの分に */
export function minutesOf(t: string): number {
  const time = t.includes("T") ? t.split("T")[1] : t;
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** date を含む週の 7 日（weekStartsOn 0 = 日曜, 1 = 月曜） */
export function weekDates(date: string, weekStartsOn: 0 | 1 = 1): string[] {
  const d = parseDate(date);
  const offset = (d.getDay() - weekStartsOn + 7) % 7;
  const first = ymd(
    new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset),
  );
  return Array.from({ length: 7 }, (_, i) => shiftDate(first, i));
}

export interface Placed<T> {
  item: T;
  /** 0 から数えた列 */
  col: number;
  /** その重なりの塊の列数 */
  cols: number;
}

/** 重なる予定を列に分ける。start / end は分などの数値。返り値は start の早い順 */
export function layoutOverlaps<T extends { start: number; end: number }>(
  items: T[],
): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    cluster.forEach((p) => (p.cols = colEnds.length));
    out.push(...cluster);
    cluster = [];
    colEnds = [];
  };
  for (const it of sorted) {
    if (it.start >= clusterEnd) flush();
    let col = colEnds.findIndex((e) => e <= it.start);
    if (col < 0) {
      col = colEnds.length;
      colEnds.push(it.end);
    } else colEnds[col] = it.end;
    cluster.push({ item: it, col, cols: 1 });
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  flush();
  return out;
}

/** その日にかかる予定を、その日の 0〜1440 分に切って返す */
export function eventsForDay(
  date: string,
  events: ScheduleEvent[],
): { event: ScheduleEvent; start: number; end: number }[] {
  return events
    .filter(
      (e) =>
        e.start.slice(0, 10) <= date &&
        date <= e.end.slice(0, 10) &&
        !(
          e.end.slice(0, 10) === date &&
          minutesOf(e.end) === 0 &&
          e.start.slice(0, 10) !== date
        ),
    )
    .map((e) => ({
      event: e,
      start: e.start.slice(0, 10) < date ? 0 : minutesOf(e.start),
      end: e.end.slice(0, 10) > date ? 1440 : minutesOf(e.end),
    }))
    .filter((x) => x.end > x.start);
}

/** 開始日ごとにまとめた予定（日付順・各日の中は開始時刻順） */
export function groupByDay(
  events: ScheduleEvent[],
): { date: string; events: ScheduleEvent[] }[] {
  const map = new Map<string, ScheduleEvent[]>();
  for (const e of events) {
    const d = e.start.slice(0, 10);
    if (!map.has(d)) map.set(d, []);
    map.get(d)!.push(e);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({
      date,
      events: list.sort(
        (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end),
      ),
    }));
}

/** 現在時刻（now が無ければ描画後に端末の時計から取り、1 分ごとに更新） */
function useNow(now?: string): string | undefined {
  const [clock, setClock] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (now !== undefined) return;
    const tick = () => {
      const d = new Date();
      setClock(`${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
    };
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [now]);
  return now ?? clock;
}

interface TimeGridProps {
  events: ScheduleEvent[];
  /** 表示の基準日 "YYYY-MM-DD"（初期値。前・次で内部で動く） */
  date: string;
  onDateChange?: (date: string) => void;
  startHour?: number;
  endHour?: number;
  /** 1 時間の高さ（px） */
  hourHeight?: number;
  /** 現在時刻 "YYYY-MM-DDTHH:mm"（テスト・SSR 用に固定できる） */
  now?: string;
  showNow?: boolean;
  onEventClick?: (event: ScheduleEvent) => void;
  className?: string;
}

function TimeGrid({
  days,
  step,
  events,
  date,
  onDateChange,
  startHour = 8,
  endHour = 20,
  hourHeight = 48,
  now,
  showNow = true,
  onEventClick,
  className = "",
  heading,
  setDate,
}: TimeGridProps & {
  days: string[];
  step: number;
  heading: string;
  setDate: (d: string) => void;
}) {
  const current = useNow(now);
  const today = current?.slice(0, 10);
  const nowMin = current ? minutesOf(current) : null;
  const top = startHour * 60;
  const bottom = endHour * 60;
  const px = (min: number) =>
    ((Math.min(bottom, Math.max(top, min)) - top) / 60) * hourHeight;
  const hours = Array.from(
    { length: endHour - startHour + 1 },
    (_, i) => startHour + i,
  );
  const nav =
    "rounded-md border border-slate-300 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50";
  const go = (d: string) => {
    setDate(d);
    onDateChange?.(d);
  };
  return (
    <section className={["w-full", className].join(" ")}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 aria-live="polite" className="text-lg font-semibold text-slate-900">
          {heading}
        </h2>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label={step === 1 ? "前の日" : "前の週"}
            onClick={() => go(shiftDate(date, -step))}
            className={nav}
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => today && go(today)}
            disabled={!today}
            className={nav}
          >
            今日
          </button>
          <button
            type="button"
            aria-label={step === 1 ? "次の日" : "次の週"}
            onClick={() => go(shiftDate(date, step))}
            className={nav}
          >
            ›
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <div
          className="min-w-max"
          style={{ minWidth: days.length > 1 ? 640 : undefined }}
        >
          {days.length > 1 && (
            <div className="flex border-b border-slate-200 bg-slate-50">
              <div className="w-14 shrink-0" />
              {days.map((d) => (
                <div
                  key={d}
                  className="flex-1 border-l border-slate-200 py-1.5 text-center text-xs"
                >
                  <span
                    className={
                      parseDate(d).getDay() === 0
                        ? "text-red-600"
                        : parseDate(d).getDay() === 6
                          ? "text-blue-600"
                          : "text-slate-600"
                    }
                  >
                    {WEEK[parseDate(d).getDay()]}
                  </span>{" "}
                  <span
                    aria-current={d === today ? "date" : undefined}
                    className={[
                      "inline-flex h-6 w-6 items-center justify-center rounded-full font-semibold",
                      d === today ? "bg-blue-600 text-white" : "text-slate-800",
                    ].join(" ")}
                  >
                    {Number(d.slice(8))}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div
            className="relative flex"
            style={{ height: (endHour - startHour) * hourHeight + 8 }}
          >
            <div aria-hidden className="relative w-14 shrink-0">
              {hours.map((h) => (
                <span
                  key={h}
                  className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-slate-500"
                  style={{ top: (h - startHour) * hourHeight + 4 }}
                >
                  {pad(h)}:00
                </span>
              ))}
            </div>
            {days.map((d) => {
              const placed = layoutOverlaps(
                eventsForDay(d, events).filter(
                  (x) => x.end > top && x.start < bottom,
                ),
              );
              return (
                <div
                  key={d}
                  role="group"
                  aria-label={`${dayLabel(d)}、予定 ${placed.length} 件`}
                  className="relative flex-1 border-l border-slate-200"
                  style={{ marginTop: 4 }}
                >
                  {hours.map((h) => (
                    <div
                      key={h}
                      aria-hidden
                      className="absolute inset-x-0 border-t border-slate-100"
                      style={{ top: (h - startHour) * hourHeight }}
                    />
                  ))}
                  {placed.map(({ item, col, cols }) => {
                    const e = item.event;
                    const h = Math.max(18, px(item.end) - px(item.start) - 2);
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => onEventClick?.(e)}
                        aria-label={`${hm(item.start)}〜${hm(item.end)} ${e.title}${e.location ? `（${e.location}）` : ""}`}
                        className={[
                          "absolute overflow-hidden rounded border-l-4 px-1.5 py-0.5 text-left text-[11px] leading-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                          COLOR[e.color ?? "blue"],
                        ].join(" ")}
                        style={{
                          top: px(item.start) + 1,
                          height: h,
                          left: `calc(${(col / cols) * 100}% + 2px)`,
                          width: `calc(${100 / cols}% - 4px)`,
                        }}
                      >
                        <span className="block truncate font-semibold">
                          {e.title}
                        </span>
                        {h > 30 && (
                          <span className="block truncate tabular-nums opacity-75">
                            {hm(item.start)}〜{hm(item.end)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {showNow &&
                    d === today &&
                    nowMin !== null &&
                    nowMin >= top &&
                    nowMin <= bottom && (
                      <div
                        aria-hidden
                        data-now-line
                        className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-red-500"
                        style={{ top: px(nowMin) }}
                      >
                        <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-red-500" />
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export type DayViewProps = TimeGridProps;

export function DayView(props: DayViewProps) {
  const [date, setDate] = useState(props.date);
  return (
    <TimeGrid
      {...props}
      date={date}
      setDate={setDate}
      days={[date]}
      step={1}
      heading={`${date.slice(0, 4)}年${dayLabel(date)}`}
    />
  );
}

export interface WeekViewProps extends TimeGridProps {
  weekStartsOn?: 0 | 1;
}

export function WeekView({ weekStartsOn = 1, ...props }: WeekViewProps) {
  const [date, setDate] = useState(props.date);
  const days = weekDates(date, weekStartsOn);
  const heading = `${days[0].slice(0, 4)}年${Number(days[0].slice(5, 7))}月${Number(days[0].slice(8))}日 〜 ${Number(days[6].slice(5, 7))}月${Number(days[6].slice(8))}日`;
  return (
    <TimeGrid
      {...props}
      date={date}
      setDate={setDate}
      days={days}
      step={7}
      heading={heading}
    />
  );
}

export interface AgendaViewProps {
  events: ScheduleEvent[];
  /** この日以降だけを出す "YYYY-MM-DD" */
  from?: string;
  /** from から何日分を出すか */
  days?: number;
  onEventClick?: (event: ScheduleEvent) => void;
  emptyText?: string;
  className?: string;
}

const DOT = {
  blue: "bg-blue-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  violet: "bg-violet-500",
  slate: "bg-slate-500",
} as const;

export function AgendaView({
  events,
  from,
  days,
  onEventClick,
  emptyText = "予定はありません",
  className = "",
}: AgendaViewProps) {
  const until = from && days ? shiftDate(from, days) : undefined;
  const groups = groupByDay(
    events.filter(
      (e) =>
        (!from || e.end.slice(0, 10) >= from) &&
        (!until || e.start.slice(0, 10) < until),
    ),
  );
  if (!groups.length)
    return (
      <p className={["text-sm text-slate-500", className].join(" ")}>
        {emptyText}
      </p>
    );
  return (
    <div
      className={[
        "divide-y divide-slate-100 rounded-lg border border-slate-200",
        className,
      ].join(" ")}
    >
      {groups.map((g) => (
        <section
          key={g.date}
          aria-labelledby={`agenda-${g.date}`}
          className="flex gap-4 p-3"
        >
          <h3
            id={`agenda-${g.date}`}
            className="w-24 shrink-0 text-sm font-semibold text-slate-800"
          >
            {dayLabel(g.date)}
          </h3>
          <ul className="min-w-0 flex-1 space-y-1">
            {g.events.map((e) => {
              const multi = e.end.slice(0, 10) !== e.start.slice(0, 10);
              const time = `${hm(minutesOf(e.start))}〜${multi ? `${Number(e.end.slice(5, 7))}/${Number(e.end.slice(8, 10))} ` : ""}${hm(minutesOf(e.end))}`;
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => onEventClick?.(e)}
                    className="flex w-full items-center gap-3 rounded px-2 py-1 text-left text-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <span
                      aria-hidden
                      className={[
                        "h-2 w-2 shrink-0 rounded-full",
                        DOT[e.color ?? "blue"],
                      ].join(" ")}
                    />
                    <span className="w-28 shrink-0 tabular-nums text-xs text-slate-500">
                      {time}
                    </span>
                    <span className="min-w-0 truncate text-slate-900">
                      {e.title}
                    </span>
                    {e.location && (
                      <span className="ml-auto shrink-0 text-xs text-slate-500">
                        {e.location}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
