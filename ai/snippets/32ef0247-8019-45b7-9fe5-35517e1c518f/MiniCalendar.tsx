/**
 * MiniCalendar — 数日ぶんの日付を横 1 列に並べたストリップ（予約・番組表の日付切り替え）
 *
 * 設計参考: Mantine MiniCalendar
 * - numberOfDays 日ぶんを並べ、前後ボタンで表示範囲を step 日（既定は表示日数）ずつ送る
 * - 先頭の日は startDate（制御）か defaultStartDate（非制御）。min／max の外は押せない
 * - radiogroup ＋ roving tabindex。←→ で 1 日ずつ動き、端を越えると表示範囲も 1 日ずれる
 * - 土曜は青・日曜は赤、今日には「今日」の印と aria-current="date"
 */

import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const same = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** start から n 日ぶんの日付 */
export const stripDays = (start: Date, n: number) =>
  Array.from({ length: Math.max(0, n) }, (_, i) =>
    addDays(startOfDay(start), i),
  );

/** 範囲 [min, max] の中か（日単位） */
export const inDayRange = (d: Date, min?: Date, max?: Date) =>
  !(min && startOfDay(d) < startOfDay(min)) &&
  !(max && startOfDay(d) > startOfDay(max));

/** 日付が表示範囲に入るように先頭日をずらす */
export function ensureVisible(start: Date, n: number, d: Date): Date {
  const s = startOfDay(start);
  const t = startOfDay(d);
  if (t < s) return t;
  const last = addDays(s, n - 1);
  if (t > last) return addDays(t, -(n - 1));
  return s;
}

export interface MiniCalendarProps {
  value: Date | null;
  onChange: (date: Date) => void;
  numberOfDays?: number;
  startDate?: Date;
  defaultStartDate?: Date;
  onStartDateChange?: (date: Date) => void;
  /** 前後ボタンで送る日数（既定: numberOfDays） */
  step?: number;
  min?: Date;
  max?: Date;
  locale?: string;
  "aria-label"?: string;
  className?: string;
}

export function MiniCalendar({
  value,
  onChange,
  numberOfDays = 7,
  startDate,
  defaultStartDate,
  onStartDateChange,
  step,
  min,
  max,
  locale = "ja-JP",
  "aria-label": ariaLabel = "日付",
  className,
}: MiniCalendarProps) {
  const [innerStart, setInnerStart] = useState(() =>
    startOfDay(defaultStartDate ?? value ?? new Date()),
  );
  const start = startDate ? startOfDay(startDate) : innerStart;
  const days = useMemo(
    () => stripDays(start, numberOfDays),
    [start, numberOfDays],
  );
  const [focus, setFocus] = useState<Date | null>(null);
  const today = useMemo(() => startOfDay(new Date()), []);
  const rowRef = useRef<HTMLDivElement>(null);
  const shouldFocus = useRef(false);

  const setStart = (d: Date) => {
    if (!startDate) setInnerStart(d);
    onStartDateChange?.(d);
  };

  const active =
    (focus && days.some((d) => same(d, focus)) && focus) ||
    (value && days.find((d) => same(d, value))) ||
    days.find((d) => inDayRange(d, min, max)) ||
    days[0];

  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    rowRef.current
      ?.querySelector<HTMLButtonElement>('button[tabindex="0"]')
      ?.focus();
  });

  const n = step ?? numberOfDays;
  const prevDisabled = Boolean(
    min && startOfDay(addDays(start, -1)) < startOfDay(min),
  );
  const nextDisabled = Boolean(
    max && addDays(start, numberOfDays) > startOfDay(max),
  );

  function onKeyDown(e: KeyboardEvent) {
    const delta: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
    let next: Date | null = null;
    if (e.key in delta) next = addDays(active, delta[e.key]);
    else if (e.key === "Home") next = days[0];
    else if (e.key === "End") next = days[days.length - 1];
    if (!next) return;
    e.preventDefault();
    if (!inDayRange(next, min, max)) return;
    shouldFocus.current = true;
    setFocus(next);
    const s = ensureVisible(start, numberOfDays, next);
    if (!same(s, start)) setStart(s);
  }

  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const full = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
  const month = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
  });
  const nav =
    "shrink-0 rounded-md p-2 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <div className={cx("inline-flex flex-col gap-1", className)}>
      <div
        aria-live="polite"
        className="px-10 text-xs font-medium text-slate-500"
      >
        {month.format(days[0])}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`前の${n}日`}
          className={nav}
          disabled={prevDisabled}
          onClick={() => setStart(addDays(start, -n))}
        >
          ‹
        </button>
        <div
          ref={rowRef}
          role="radiogroup"
          aria-label={ariaLabel}
          onKeyDown={onKeyDown}
          className="flex gap-1"
        >
          {days.map((d) => {
            const selected = value !== null && same(d, value);
            const off = !inDayRange(d, min, max);
            const dow = d.getDay();
            const isToday = same(d, today);
            return (
              <button
                key={d.toISOString()}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={full.format(d)}
                aria-current={isToday ? "date" : undefined}
                disabled={off}
                tabIndex={same(d, active) ? 0 : -1}
                onClick={() => {
                  setFocus(d);
                  onChange(d);
                }}
                onFocus={() => setFocus(d)}
                className={cx(
                  "flex w-12 flex-col items-center gap-0.5 rounded-lg border py-1.5 text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                  selected
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-transparent hover:bg-slate-100",
                  "disabled:cursor-not-allowed disabled:opacity-30",
                )}
              >
                <span
                  className={cx(
                    "text-xs",
                    selected
                      ? "text-blue-100"
                      : dow === 0
                        ? "text-red-500"
                        : dow === 6
                          ? "text-blue-500"
                          : "text-slate-500",
                  )}
                >
                  {weekday.format(d)}
                </span>
                <span className="text-base font-semibold">{d.getDate()}</span>
                <span
                  aria-hidden="true"
                  className={cx(
                    "size-1 rounded-full",
                    isToday
                      ? selected
                        ? "bg-white"
                        : "bg-blue-500"
                      : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-label={`次の${n}日`}
          className={nav}
          disabled={nextDisabled}
          onClick={() => setStart(addDays(start, n))}
        >
          ›
        </button>
      </div>
    </div>
  );
}
