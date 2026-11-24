/**
 * DateRangePicker — 開始日・終了日をカレンダーで選ぶ期間選択（プリセット付き）
 *
 * 設計参考: Material UI DateRangePicker, shadcn/ui Date Picker(range), Vuetify v-date-picker(multiple="range")
 * - 1 回目のクリックで開始日、2 回目で終了日（開始より前を押したら入れ替える）。選択途中はホバーで範囲をプレビュー
 * - 「今日」「過去 7 日」「今月」「先月」などのプリセット。maxDays で期間の上限、min / max で選べる日を制限
 * - 日付は "YYYY-MM-DD" の文字列で受け渡す（タイムゾーンのずれを避けるため内部も UTC の日単位で計算）
 * - 矢印キーで日を移動、Enter / Space で選択（ロービングタブインデックス）
 */

import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

export interface DateRange {
  start: string;
  end: string;
}

const DAY = 86_400_000;
const toDay = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) / DAY;
const fromDay = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => fromDay(toDay(s) + n);
export const daysBetween = (a: string, b: string) => toDay(b) - toDay(a);
/** 端末のローカル日付で今日を "YYYY-MM-DD" で返す */
export const todayString = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

export function presetRanges(today: string): { label: string; range: DateRange }[] {
  const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const monthStart = (yy: number, mm: number) => fromDay(Date.UTC(yy, mm - 1, 1) / DAY);
  const monthEnd = (yy: number, mm: number) => fromDay(Date.UTC(yy, mm, 0) / DAY);
  const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
  return [
    { label: "今日", range: { start: today, end: today } },
    { label: "過去 7 日", range: { start: addDays(today, -6), end: today } },
    { label: "過去 30 日", range: { start: addDays(today, -29), end: today } },
    { label: "今月", range: { start: monthStart(y, m), end: monthEnd(y, m) } },
    { label: "先月", range: { start: monthStart(py, pm), end: monthEnd(py, pm) } },
  ];
}

/** 開始・終了の 2 クリックで範囲を作る。1 クリック目は { start, end: "" } */
export function nextRange(current: DateRange, clicked: string): DateRange {
  if (!current.start || current.end) return { start: clicked, end: "" };
  return clicked < current.start ? { start: clicked, end: current.start } : { start: current.start, end: clicked };
}

interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  min?: string;
  max?: string;
  /** 期間の最大日数（開始日・終了日を含む） */
  maxDays?: number;
  presets?: boolean;
  /** 週の始まり（0 = 日曜, 1 = 月曜） */
  weekStartsOn?: 0 | 1;
  today?: string;
  className?: string;
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

export function DateRangePicker({ value, onChange, min, max, maxDays, presets = true, weekStartsOn = 0, today: todayProp, className = "" }: DateRangePickerProps) {
  const [today] = useState(() => todayProp ?? todayString());
  const [month, setMonth] = useState(() => (value.start || today).slice(0, 7));
  const [focus, setFocus] = useState(() => value.start || today);
  const [hover, setHover] = useState("");
  const gridRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const days = useMemo(() => {
    const first = `${month}-01`;
    const offset = (new Date(toDay(first) * DAY).getUTCDay() - weekStartsOn + 7) % 7;
    return Array.from({ length: 42 }, (_, i) => addDays(first, i - offset));
  }, [month, weekStartsOn]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus, month]);

  const limitOk = (d: string) => {
    if ((min && d < min) || (max && d > max)) return false;
    if (maxDays && value.start && !value.end) return Math.abs(daysBetween(value.start, d)) + 1 <= maxDays;
    return true;
  };

  const select = (d: string) => {
    if (!limitOk(d)) return;
    onChange(nextRange(value, d));
    setHover("");
  };

  const shiftMonth = (n: number) => {
    const [y, m] = month.split("-").map(Number) as [number, number];
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(t.toISOString().slice(0, 7));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (delta !== undefined) {
      e.preventDefault();
      const next = addDays(focus, delta);
      moveFocus.current = true;
      setFocus(next);
      if (next.slice(0, 7) !== month) setMonth(next.slice(0, 7));
      if (value.start && !value.end) setHover(next);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(focus);
    }
  };

  const end = value.end || (value.start && hover ? hover : "");
  const [lo, hi] = value.start && end ? (end < value.start ? [end, value.start] : [value.start, end]) : [value.start, value.start];
  const title = `${month.slice(0, 4)}年${Number(month.slice(5, 7))}月`;
  const weekLabels = [...WEEK.slice(weekStartsOn), ...WEEK.slice(0, weekStartsOn)];

  return (
    <div className={`inline-flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:flex-row ${className}`}>
      {presets && (
        <ul className="flex flex-wrap gap-1 sm:w-28 sm:flex-col" aria-label="期間のプリセット">
          {presetRanges(today).map((p) => (
            <li key={p.label}>
              <button
                type="button"
                onClick={() => {
                  onChange(p.range);
                  setMonth(p.range.start.slice(0, 7));
                  setFocus(p.range.start);
                }}
                className={`w-full rounded px-2 py-1 text-left text-xs hover:bg-slate-100 ${value.start === p.range.start && value.end === p.range.end ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-700"}`}
              >
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" aria-label="前の月" onClick={() => shiftMonth(-1)} className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100">‹</button>
          <span aria-live="polite" className="text-sm font-semibold text-slate-900">{title}</span>
          <button type="button" aria-label="次の月" onClick={() => shiftMonth(1)} className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100">›</button>
        </div>
        <div role="grid" aria-label={title} ref={gridRef} onKeyDown={onKeyDown} onMouseLeave={() => setHover("")} className="grid grid-cols-7 gap-y-1 text-center">
          {weekLabels.map((w) => (
            <span key={w} role="columnheader" className="text-xs text-slate-400">{w}</span>
          ))}
          {days.map((d) => {
            const outside = d.slice(0, 7) !== month;
            const disabled = !limitOk(d);
            const edge = d === lo || d === hi;
            const inRange = lo && hi && d > lo && d < hi;
            return (
              <button
                key={d}
                type="button"
                role="gridcell"
                data-day={d}
                tabIndex={d === focus ? 0 : -1}
                disabled={disabled}
                aria-selected={!!(edge && lo) || !!inRange}
                aria-current={d === today ? "date" : undefined}
                aria-label={`${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`}
                onClick={() => {
                  setFocus(d);
                  select(d);
                }}
                onMouseEnter={() => value.start && !value.end && setHover(d)}
                className={`h-8 w-9 text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:text-slate-300 ${
                  edge && lo ? "rounded-md bg-blue-600 text-white" : inRange ? "bg-blue-50 text-blue-800" : outside ? "text-slate-300" : "rounded-md text-slate-800 hover:bg-slate-100"
                } ${d === today && !edge ? "font-bold" : ""}`}
              >
                {Number(d.slice(8, 10))}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500" aria-live="polite">
          {value.start ? `${value.start} 〜 ${value.end || "終了日を選択"}` : "開始日を選択"}
          {value.start && value.end ? `（${daysBetween(value.start, value.end) + 1} 日間）` : ""}
        </p>
      </div>
    </div>
  );
}
