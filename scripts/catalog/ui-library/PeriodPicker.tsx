/**
 * PeriodPicker — 週（ISO 週番号）や四半期をまとめて 1 つ選ぶピッカー
 *
 * 設計参考: Mantine WeekPicker, Mantine QuarterPicker
 * - WeekPicker: 月曜始まりのカレンダーで行ごとに週を選ぶ。左端に ISO 8601 の週番号（W01〜W53）を出す
 * - QuarterPicker: 年を前後に送りながら Q1〜Q4 を選ぶ。fiscalStartMonth=4 で 4 月始まりの会計年度にも対応
 * - どちらも radiogroup ＋ roving tabindex。↑↓（四半期は ←→ も）で移動し、Enter／Space で選ぶ
 * - 値は { start, end } の期間（end はその期間の最終日）。週・四半期の計算は純粋関数で export する
 */

import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const day = (y: number, m: number, d: number) => new Date(y, m, d);
const addDays = (d: Date, n: number) =>
  day(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** その日を含む週の月曜日 */
export const startOfIsoWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

/** ISO 8601 の週番号（週は月曜始まり、木曜を含む年に属する） */
export function isoWeek(d: Date): { year: number; week: number } {
  const thursday = addDays(startOfIsoWeek(d), 3);
  const year = thursday.getFullYear();
  const jan4 = day(year, 0, 4);
  const week1 = startOfIsoWeek(jan4);
  const diff = Math.round((thursday.getTime() - week1.getTime()) / 86400000);
  return { year, week: Math.floor(diff / 7) + 1 };
}

export interface Period {
  start: Date;
  end: Date;
}

/** その日を含む週（月曜〜日曜） */
export const weekRange = (d: Date): Period => {
  const start = startOfIsoWeek(d);
  return { start, end: addDays(start, 6) };
};

/** 四半期（1〜4）。fiscalStartMonth は 1〜12（4 なら 4〜6 月が Q1）。year はその期の年度 */
export function quarterOf(
  d: Date,
  fiscalStartMonth = 1,
): { year: number; quarter: number } {
  const offset = (d.getMonth() - (fiscalStartMonth - 1) + 12) % 12;
  const year =
    d.getMonth() < fiscalStartMonth - 1 ? d.getFullYear() - 1 : d.getFullYear();
  return { year, quarter: Math.floor(offset / 3) + 1 };
}

/** 年度と四半期 → 期間 */
export function quarterRange(
  year: number,
  quarter: number,
  fiscalStartMonth = 1,
): Period {
  const firstMonth = fiscalStartMonth - 1 + (quarter - 1) * 3;
  return { start: day(year, firstMonth, 1), end: day(year, firstMonth + 3, 0) };
}

/** 四半期の月の範囲の表示（例: 4〜6月） */
export const quarterMonthsLabel = (quarter: number, fiscalStartMonth = 1) => {
  const first = ((fiscalStartMonth - 1 + (quarter - 1) * 3) % 12) + 1;
  const last = ((first + 1) % 12) + 1;
  return `${first}〜${last}月`;
};

/* ---------------------------------------------------------------- WeekPicker */

export interface WeekPickerProps {
  value: Period | null;
  onChange: (week: Period & { year: number; week: number }) => void;
  min?: Date;
  max?: Date;
  locale?: string;
  className?: string;
}

export function WeekPicker({
  value,
  onChange,
  min,
  max,
  locale = "ja-JP",
  className,
}: WeekPickerProps) {
  const [month, setMonth] = useState(() => {
    const base = value?.start ?? new Date();
    return day(base.getFullYear(), base.getMonth(), 1);
  });
  const [focus, setFocus] = useState<Date>(() =>
    startOfIsoWeek(value?.start ?? new Date()),
  );
  const gridRef = useRef<HTMLDivElement>(null);
  const shouldFocus = useRef(false);

  const weeks = useMemo(() => {
    const first = startOfIsoWeek(month);
    const lastOfMonth = day(month.getFullYear(), month.getMonth() + 1, 0);
    const list: Date[] = [];
    for (let s = first; s <= lastOfMonth; s = addDays(s, 7)) list.push(s);
    return list;
  }, [month]);

  // フォーカス中の週が表示中の月に無ければ先頭の週へ
  const focusInView = weeks.some((w) => sameDay(w, focus)) ? focus : weeks[0];

  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  });

  const disabled = (start: Date) =>
    Boolean(
      (min &&
        addDays(start, 6) <
          day(min.getFullYear(), min.getMonth(), min.getDate())) ||
      (max && start > max),
    );

  function move(next: Date) {
    shouldFocus.current = true;
    setFocus(next);
    const inView = weeks.some((w) => sameDay(w, next));
    if (!inView) {
      // 週の木曜日が属する月を表示する
      const thu = addDays(next, 3);
      setMonth(day(thu.getFullYear(), thu.getMonth(), 1));
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    const map: Record<string, Date> = {
      ArrowUp: addDays(focusInView, -7),
      ArrowDown: addDays(focusInView, 7),
      PageUp: addDays(focusInView, -28),
      PageDown: addDays(focusInView, 28),
    };
    if (map[e.key]) {
      e.preventDefault();
      move(map[e.key]);
    }
  }

  const select = (start: Date) => {
    if (disabled(start)) return;
    setFocus(start);
    onChange({ ...weekRange(start), ...isoWeek(start) });
  };

  const title = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
  }).format(month);
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
      day(2024, 0, 1 + i),
    ),
  );
  const nav =
    "rounded p-1.5 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

  return (
    <div
      className={cx(
        "w-80 rounded-lg border border-slate-200 bg-white p-3",
        className,
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="前の月"
          className={nav}
          onClick={() =>
            setMonth(day(month.getFullYear(), month.getMonth() - 1, 1))
          }
        >
          ‹
        </button>
        <div
          aria-live="polite"
          className="text-sm font-semibold text-slate-900"
        >
          {title}
        </div>
        <button
          type="button"
          aria-label="次の月"
          className={nav}
          onClick={() =>
            setMonth(day(month.getFullYear(), month.getMonth() + 1, 1))
          }
        >
          ›
        </button>
      </div>
      <div
        aria-hidden="true"
        className="grid grid-cols-8 text-center text-xs font-medium text-slate-400"
      >
        <span className="py-1">週</span>
        {weekdays.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div
        ref={gridRef}
        role="radiogroup"
        aria-label={`${title}の週`}
        onKeyDown={onKeyDown}
        className="flex flex-col gap-0.5"
      >
        {weeks.map((start) => {
          const { week } = isoWeek(start);
          const selected =
            value !== null && sameDay(startOfIsoWeek(value.start), start);
          const off = disabled(start);
          const end = addDays(start, 6);
          const fmt = new Intl.DateTimeFormat(locale, {
            month: "numeric",
            day: "numeric",
          });
          return (
            <div
              key={start.toISOString()}
              role="radio"
              aria-checked={selected}
              aria-disabled={off || undefined}
              aria-label={`第${week}週（${fmt.format(start)}〜${fmt.format(end)}）`}
              tabIndex={sameDay(start, focusInView) ? 0 : -1}
              onClick={() => select(start)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select(start);
                }
              }}
              className={cx(
                "grid cursor-pointer grid-cols-8 items-center rounded-full text-center text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                selected ? "bg-blue-600 text-white" : "hover:bg-slate-100",
                off && "cursor-not-allowed opacity-40",
              )}
            >
              <span
                className={cx(
                  "py-1.5 text-xs",
                  selected ? "text-blue-100" : "text-slate-400",
                )}
              >
                W{String(week).padStart(2, "0")}
              </span>
              {Array.from({ length: 7 }, (_, i) => {
                const d = addDays(start, i);
                const outside = d.getMonth() !== month.getMonth();
                return (
                  <span
                    key={i}
                    className={cx(
                      "py-1.5",
                      !selected && outside && "text-slate-300",
                    )}
                  >
                    {d.getDate()}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- QuarterPicker */

export interface QuarterValue {
  year: number;
  quarter: number;
}

export interface QuarterPickerProps {
  value: QuarterValue | null;
  onChange: (value: QuarterValue & Period) => void;
  /** 会計年度の始まりの月（1〜12、既定 1 月） */
  fiscalStartMonth?: number;
  minYear?: number;
  maxYear?: number;
  /** 年の表示（既定: 「2026年度」または「2026年」） */
  yearLabel?: (year: number) => string;
  className?: string;
}

export function QuarterPicker({
  value,
  onChange,
  fiscalStartMonth = 1,
  minYear,
  maxYear,
  yearLabel,
  className,
}: QuarterPickerProps) {
  const [year, setYear] = useState(
    () => value?.year ?? quarterOf(new Date(), fiscalStartMonth).year,
  );
  const [focusQ, setFocusQ] = useState(value?.quarter ?? 1);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const label =
    yearLabel ??
    ((y: number) => (fiscalStartMonth === 1 ? `${y}年` : `${y}年度`));

  function onKeyDown(e: KeyboardEvent, q: number) {
    const delta: Record<string, number> = {
      ArrowLeft: -1,
      ArrowUp: -2,
      ArrowRight: 1,
      ArrowDown: 2,
    };
    if (e.key in delta) {
      e.preventDefault();
      const next = Math.min(4, Math.max(1, q + delta[e.key]));
      setFocusQ(next);
      refs.current[next - 1]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const next = e.key === "Home" ? 1 : 4;
      setFocusQ(next);
      refs.current[next - 1]?.focus();
    }
  }

  const nav =
    "rounded p-1.5 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-30";

  return (
    <div
      className={cx(
        "w-72 rounded-lg border border-slate-200 bg-white p-3",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="前の年"
          className={nav}
          disabled={minYear !== undefined && year <= minYear}
          onClick={() => setYear(year - 1)}
        >
          ‹
        </button>
        <div
          aria-live="polite"
          className="text-sm font-semibold text-slate-900"
        >
          {label(year)}
        </div>
        <button
          type="button"
          aria-label="次の年"
          className={nav}
          disabled={maxYear !== undefined && year >= maxYear}
          onClick={() => setYear(year + 1)}
        >
          ›
        </button>
      </div>
      <div
        role="radiogroup"
        aria-label={`${label(year)}の四半期`}
        className="grid grid-cols-2 gap-2"
      >
        {[1, 2, 3, 4].map((q) => {
          const selected =
            value !== null && value.year === year && value.quarter === q;
          return (
            <button
              key={q}
              ref={(el) => {
                refs.current[q - 1] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={q === focusQ ? 0 : -1}
              onKeyDown={(e) => onKeyDown(e, q)}
              onClick={() => {
                setFocusQ(q);
                onChange({
                  year,
                  quarter: q,
                  ...quarterRange(year, q, fiscalStartMonth),
                });
              }}
              className={cx(
                "flex flex-col items-center rounded-md border px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                selected
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50",
              )}
            >
              <span className="font-semibold">Q{q}</span>
              <span
                className={cx(
                  "text-xs",
                  selected ? "text-blue-100" : "text-slate-500",
                )}
              >
                {quarterMonthsLabel(q, fiscalStartMonth)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
