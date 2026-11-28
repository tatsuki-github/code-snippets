/**
 * YearCalendar — 1 年 12 か月の小さな月を並べた年表示カレンダー（予定のある日に印、日付を押して選ぶ）
 *
 * 設計参考: Mantine Schedule YearView, Mantine YearPicker, Apple カレンダーの年表示
 * - 日付は "YYYY-MM-DD" の文字列で扱う。予定（events）のある日に点、件数が多い日は濃い点（countByDate）
 * - 日付はボタン。押すと選択（aria-pressed）して onSelect。selected を渡せば制御、渡さなければ内部で持つ
 * - ←→↑↓ で 1 日・1 週、PageUp / PageDown で 1 か月動く。年をまたぐと表示年も移る（roving tabindex）
 * - 今日は aria-current="date"、土日・祝日は色分け。前年・翌年・今年のボタン付き
 */

import { KeyboardEvent, useEffect, useRef, useState } from "react";

export interface YearEvent {
  /** "YYYY-MM-DD" */
  date: string;
  title?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const shift = (s: string, days: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + days);
  return ymd(d);
};
const shiftMonth = (s: string, months: number) => {
  const d = parse(s);
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(
    target.getFullYear(),
    target.getMonth() + 1,
    0,
  ).getDate();
  return ymd(
    new Date(
      target.getFullYear(),
      target.getMonth(),
      Math.min(d.getDate(), last),
    ),
  );
};

/** その月の 6 週 × 7 日。月の外は null（weekStart 0 = 日曜, 1 = 月曜） */
export function yearMonthGrid(
  year: number,
  month: number,
  weekStart: 0 | 1 = 0,
): (string | null)[] {
  const first = new Date(year, month - 1, 1);
  const offset = (first.getDay() - weekStart + 7) % 7;
  const days = new Date(year, month, 0).getDate();
  return Array.from({ length: 42 }, (_, i) => {
    const d = i - offset + 1;
    return d >= 1 && d <= days ? `${year}-${pad(month)}-${pad(d)}` : null;
  });
}

/** 日付ごとの予定件数 */
export function countByDate(events: YearEvent[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of events) out[e.date] = (out[e.date] ?? 0) + 1;
  return out;
}

export interface YearCalendarProps {
  /** 最初に出す年（省略で今年） */
  year?: number;
  events?: YearEvent[];
  selected?: string | null;
  onSelect?: (date: string) => void;
  onYearChange?: (year: number) => void;
  weekStart?: 0 | 1;
  holidays?: Record<string, string>;
  /** 今日 "YYYY-MM-DD"（テスト・SSR 用に外から渡せる） */
  today?: string;
  className?: string;
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

export function YearCalendar({
  year,
  events = [],
  selected,
  onSelect,
  onYearChange,
  weekStart = 0,
  holidays = {},
  today,
  className = "",
}: YearCalendarProps) {
  const [clockToday, setClockToday] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (today === undefined) setClockToday(ymd(new Date()));
  }, [today]);
  const todayStr = today ?? clockToday;
  const [shown, setShown] = useState(
    () =>
      year ?? (today ? Number(today.slice(0, 4)) : new Date().getFullYear()),
  );
  const [inner, setInner] = useState<string | null>(null);
  const sel = selected !== undefined ? selected : inner;
  const [focus, setFocus] = useState<string>(
    sel && sel.startsWith(String(shown))
      ? sel
      : todayStr?.startsWith(String(shown))
        ? todayStr
        : `${shown}-01-01`,
  );
  const counts = countByDate(events);
  const rootRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const labels = Array.from({ length: 7 }, (_, i) => WEEK[(i + weekStart) % 7]);

  const focusDate = focus.startsWith(String(shown)) ? focus : `${shown}-01-01`;

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    rootRef.current
      ?.querySelector<HTMLElement>(`[data-date="${focusDate}"]`)
      ?.focus();
  }, [focusDate]);

  function changeYear(y: number) {
    setShown(y);
    onYearChange?.(y);
  }
  function select(d: string) {
    if (selected === undefined) setInner(d);
    setFocus(d);
    onSelect?.(d);
  }
  function onKeyDown(e: KeyboardEvent) {
    const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[
      e.key
    ];
    let next: string | null = null;
    if (delta !== undefined) next = shift(focusDate, delta);
    else if (e.key === "PageDown") next = shiftMonth(focusDate, 1);
    else if (e.key === "PageUp") next = shiftMonth(focusDate, -1);
    if (!next) return;
    e.preventDefault();
    const ny = Number(next.slice(0, 4));
    if (ny !== shown) changeYear(ny);
    moved.current = true;
    setFocus(next);
  }

  const nav =
    "rounded-md border border-slate-300 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50";
  return (
    <section className={["w-full", className].join(" ")}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 aria-live="polite" className="text-lg font-semibold text-slate-900">
          {shown}年
        </h2>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label="前の年"
            onClick={() => changeYear(shown - 1)}
            className={nav}
          >
            ‹
          </button>
          <button
            type="button"
            disabled={!todayStr}
            onClick={() => {
              if (!todayStr) return;
              changeYear(Number(todayStr.slice(0, 4)));
              setFocus(todayStr);
            }}
            className={nav}
          >
            今年
          </button>
          <button
            type="button"
            aria-label="次の年"
            onClick={() => changeYear(shown + 1)}
            className={nav}
          >
            ›
          </button>
        </div>
      </div>
      <div
        ref={rootRef}
        onKeyDown={onKeyDown}
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
      >
        {Array.from({ length: 12 }, (_, mi) => {
          const month = mi + 1;
          const grid = yearMonthGrid(shown, month, weekStart);
          return (
            <table
              key={month}
              aria-label={`${shown}年${month}月`}
              className="w-full table-fixed border-collapse text-center text-[11px]"
            >
              <caption className="pb-1 text-left text-sm font-semibold text-slate-800">
                {month}月
              </caption>
              <thead>
                <tr>
                  {labels.map((w) => (
                    <th
                      key={w}
                      scope="col"
                      abbr={`${w}曜日`}
                      className={[
                        "pb-0.5 font-normal",
                        w === "日"
                          ? "text-red-500"
                          : w === "土"
                            ? "text-blue-500"
                            : "text-slate-500",
                      ].join(" ")}
                    >
                      {w}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 6 }, (_, w) => (
                  <tr key={w}>
                    {grid.slice(w * 7, w * 7 + 7).map((d, k) => {
                      if (!d) return <td key={k} />;
                      const n = counts[d] ?? 0;
                      const dow = parse(d).getDay();
                      const isSel = sel === d;
                      const holiday = holidays[d];
                      return (
                        <td key={k} className="p-0">
                          <button
                            type="button"
                            data-date={d}
                            tabIndex={d === focusDate ? 0 : -1}
                            aria-pressed={isSel}
                            aria-current={d === todayStr ? "date" : undefined}
                            aria-label={`${month}月${Number(d.slice(8))}日${holiday ? ` ${holiday}` : ""}${n ? `、予定 ${n} 件` : ""}`}
                            title={holiday}
                            onClick={() => select(d)}
                            onFocus={() => setFocus(d)}
                            className={[
                              "relative mx-auto flex h-7 w-7 items-center justify-center rounded-full tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                              isSel
                                ? "bg-blue-600 font-semibold text-white"
                                : d === todayStr
                                  ? "font-semibold text-blue-700 ring-1 ring-blue-400"
                                  : holiday || dow === 0
                                    ? "text-red-600 hover:bg-slate-100"
                                    : dow === 6
                                      ? "text-blue-600 hover:bg-slate-100"
                                      : "text-slate-700 hover:bg-slate-100",
                            ].join(" ")}
                          >
                            {Number(d.slice(8))}
                            {n > 0 && (
                              <span
                                aria-hidden
                                className={[
                                  "absolute bottom-0.5 h-1 w-1 rounded-full",
                                  isSel
                                    ? "bg-white"
                                    : n >= 3
                                      ? "bg-blue-700"
                                      : "bg-blue-400",
                                ].join(" ")}
                              />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })}
      </div>
    </section>
  );
}
