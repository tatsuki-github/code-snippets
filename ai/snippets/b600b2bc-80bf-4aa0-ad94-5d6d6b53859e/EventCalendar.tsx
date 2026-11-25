/**
 * EventCalendar — 予定を月のマス目に並べるスケジュールカレンダー（予約・シフト・イベント・締め切りの一覧）
 *
 * 設計参考: Vuetify v-calendar, FullCalendar dayGridMonth, Ant Design Calendar(dateCellRender)
 * - 月表示（6 週 × 7 日）。前月・翌月・今日へ移動。週の始まりは日曜 / 月曜を選べる
 * - 複数日にまたがる予定（start〜end）は各日に出す。1 日に入りきらない分は「+n 件」で日ごとの一覧を開く
 * - 日付は "YYYY-MM-DD" の文字列で扱う（タイムゾーンで日がずれない）。holidays で祝日を赤く表示
 * - マス目は role="grid"。←→↑↓ で日付移動（月をまたぐと表示月も移る）、Enter で onDateClick
 * - 予定はボタン（onEventClick）。色は予定ごとに color で指定（既定は青）
 */

import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";

export interface CalendarEvent {
  id: string;
  title: string;
  /** "YYYY-MM-DD" */
  start: string;
  /** 終了日（含む）。省略で 1 日だけ */
  end?: string;
  /** 表示用の時刻（"10:00" など） */
  time?: string;
  color?: "blue" | "green" | "amber" | "red" | "violet" | "slate";
}

const COLOR = {
  blue: "bg-blue-100 text-blue-900 hover:bg-blue-200",
  green: "bg-emerald-100 text-emerald-900 hover:bg-emerald-200",
  amber: "bg-amber-100 text-amber-900 hover:bg-amber-200",
  red: "bg-red-100 text-red-900 hover:bg-red-200",
  violet: "bg-violet-100 text-violet-900 hover:bg-violet-200",
  slate: "bg-slate-200 text-slate-900 hover:bg-slate-300",
} as const;

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};

/** 表示する 42 日（6 週）。weekStart 0 = 日曜, 1 = 月曜 */
export function monthGrid(year: number, month: number, weekStart: 0 | 1 = 0): string[] {
  const first = new Date(year, month - 1, 1);
  const offset = (first.getDay() - weekStart + 7) % 7;
  const start = new Date(year, month - 1, 1 - offset);
  return Array.from({ length: 42 }, (_, i) => ymd(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
}

/** その日にかかる予定（開始日の早い順・複数日の予定を先に） */
export function eventsOn(date: string, events: CalendarEvent[]): CalendarEvent[] {
  return events
    .filter((e) => e.start <= date && date <= (e.end ?? e.start))
    .sort((a, b) => {
      const spanA = a.end && a.end !== a.start ? 0 : 1;
      const spanB = b.end && b.end !== b.start ? 0 : 1;
      return spanA - spanB || a.start.localeCompare(b.start) || (a.time ?? "").localeCompare(b.time ?? "");
    });
}

interface EventCalendarProps {
  events: CalendarEvent[];
  /** 表示する月 "YYYY-MM"（制御）。省略で今月から */
  month?: string;
  onMonthChange?: (month: string) => void;
  onDateClick?: (date: string) => void;
  onEventClick?: (event: CalendarEvent) => void;
  weekStart?: 0 | 1;
  /** 1 マスに出す予定の最大数 */
  maxPerDay?: number;
  holidays?: Record<string, string>;
  /** 今日（テスト・SSR 用に外から渡せる） */
  today?: string;
  renderEvent?: (e: CalendarEvent) => ReactNode;
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

export function EventCalendar({ events, month, onMonthChange, onDateClick, onEventClick, weekStart = 0, maxPerDay = 3, holidays = {}, today, renderEvent }: EventCalendarProps) {
  const todayStr = today ?? ymd(new Date());
  const [innerMonth, setInnerMonth] = useState(month ?? todayStr.slice(0, 7));
  const current = month ?? innerMonth;
  const [y, m] = current.split("-").map(Number);
  const days = monthGrid(y, m, weekStart);
  const [focus, setFocus] = useState(todayStr.startsWith(current) ? todayStr : `${current}-01`);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const labels = Array.from({ length: 7 }, (_, i) => WEEK[(i + weekStart) % 7]);

  function setMonth(next: string) {
    if (month === undefined) setInnerMonth(next);
    onMonthChange?.(next);
  }
  const shiftMonth = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1);
    const next = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    setMonth(next);
    setFocus(`${next}-01`);
  };

  // キーボードで日付を動かしたときだけフォーカスを移す
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${focus}"]`)?.focus();
  }, [focus, current]);

  function onKeyDown(e: KeyboardEvent) {
    const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    if (delta !== undefined) {
      const next = addDays(focus, delta);
      if (!next.startsWith(current)) setMonth(next.slice(0, 7));
      moved.current = true;
      setFocus(next);
    } else if (e.key === "Enter" && (e.target as HTMLElement).dataset.date) onDateClick?.(focus);
    else return;
    e.preventDefault();
  }

  const nav = "rounded-md border border-slate-300 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50";
  const eventButton = (ev: CalendarEvent, date: string) => (
    <button
      key={ev.id}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onEventClick?.(ev);
      }}
      className={["block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] leading-4", COLOR[ev.color ?? "blue"], ev.start !== date ? "rounded-l-none" : "", (ev.end ?? ev.start) !== date ? "rounded-r-none" : ""].join(" ")}
      title={`${ev.time ? `${ev.time} ` : ""}${ev.title}`}
    >
      {renderEvent ? renderEvent(ev) : (
        <>
          {ev.time && ev.start === date && <span className="mr-1 tabular-nums opacity-70">{ev.time}</span>}
          {ev.start === date || date.endsWith("-01") || parse(date).getDay() === weekStart ? ev.title : "\u00a0"}
        </>
      )}
    </button>
  );

  return (
    <section className="w-full">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 aria-live="polite" className="text-lg font-semibold text-slate-900">
          {y}年{m}月
        </h2>
        <div className="flex gap-1">
          <button type="button" onClick={() => shiftMonth(-1)} aria-label="前の月" className={nav}>
            ‹
          </button>
          <button
            type="button"
            onClick={() => {
              setMonth(todayStr.slice(0, 7));
              setFocus(todayStr);
            }}
            className={nav}
          >
            今日
          </button>
          <button type="button" onClick={() => shiftMonth(1)} aria-label="次の月" className={nav}>
            ›
          </button>
        </div>
      </div>
      <div ref={gridRef} role="grid" aria-label={`${y}年${m}月`} onKeyDown={onKeyDown} className="overflow-hidden rounded-lg border border-slate-200">
        <div role="row" className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {labels.map((w) => (
            <div key={w} role="columnheader" className={["py-1.5 text-center text-xs font-medium", w === "日" ? "text-red-600" : w === "土" ? "text-blue-600" : "text-slate-600"].join(" ")}>
              {w}
            </div>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, w) => (
          <div key={w} role="row" className="grid grid-cols-7 border-b border-slate-100 last:border-b-0">
            {days.slice(w * 7, w * 7 + 7).map((date) => {
              const inMonth = date.startsWith(current);
              const dow = parse(date).getDay();
              const list = eventsOn(date, events);
              const holiday = holidays[date];
              const overflow = list.length - maxPerDay;
              return (
                <div
                  key={date}
                  role="gridcell"
                  data-date={date}
                  tabIndex={date === focus ? 0 : -1}
                  aria-selected={date === focus}
                  aria-label={`${Number(date.slice(5, 7))}月${Number(date.slice(8))}日${holiday ? ` ${holiday}` : ""}、予定 ${list.length} 件`}
                  onClick={() => {
                    setFocus(date);
                    onDateClick?.(date);
                  }}
                  onFocus={() => setFocus(date)}
                  className={["relative min-h-24 cursor-pointer border-r border-slate-100 p-1 outline-none last:border-r-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500", inMonth ? "bg-white" : "bg-slate-50"].join(" ")}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      aria-current={date === todayStr ? "date" : undefined}
                      className={[
                        "flex h-6 w-6 items-center justify-center rounded-full text-xs",
                        date === todayStr ? "bg-blue-600 font-semibold text-white" : !inMonth ? "text-slate-400" : holiday || dow === 0 ? "text-red-600" : dow === 6 ? "text-blue-600" : "text-slate-700",
                      ].join(" ")}
                    >
                      {Number(date.slice(8))}
                    </span>
                    {holiday && <span className="truncate text-[10px] text-red-600">{holiday}</span>}
                  </div>
                  <div className="space-y-0.5">
                    {list.slice(0, overflow > 0 ? maxPerDay - 1 : maxPerDay).map((ev) => eventButton(ev, date))}
                    {overflow > 0 && (
                      <button
                        type="button"
                        aria-expanded={openDay === date}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenDay(openDay === date ? null : date);
                        }}
                        className="block w-full rounded px-1.5 text-left text-[11px] text-slate-600 hover:bg-slate-100"
                      >
                        +{overflow + 1} 件
                      </button>
                    )}
                  </div>
                  {openDay === date && (
                    <div
                      role="dialog"
                      aria-label={`${date} の予定`}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setOpenDay(null))}
                      className="absolute left-0 top-0 z-20 w-56 space-y-1 rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
                    >
                      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                        {Number(date.slice(5, 7))}月{Number(date.slice(8))}日
                        <button type="button" aria-label="閉じる" onClick={() => setOpenDay(null)} className="rounded px-1 hover:bg-slate-100">
                          ✕
                        </button>
                      </div>
                      {list.map((ev) => eventButton(ev, ev.start))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
