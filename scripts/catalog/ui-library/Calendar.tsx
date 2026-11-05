/**
 * Calendar — 月表示の日付ピッカー（範囲制限・無効日・週開始日対応）
 *
 * 設計参考: shadcn/ui Calendar(react-day-picker), Material UI DateCalendar, Vuetify v-date-picker
 * - 依存ライブラリなし。矢印キーで日付移動、PageUp/PageDown で月移動
 * - 値は Date（ローカル日付）。時刻は扱わない
 */

import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

interface CalendarProps {
  value: Date | null;
  onChange: (date: Date) => void;
  min?: Date;
  max?: Date;
  isDisabled?: (date: Date) => boolean;
  weekStartsOn?: 0 | 1;
  locale?: string;
  className?: string;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
// 日付を保ったまま月を移動する。移動先に同じ日が無ければ月末へ丸める（1/31 → 2/28）
const shiftMonth = (d: Date, n: number) => {
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), last));
};
const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function Calendar({ value, onChange, min, max, isDisabled, weekStartsOn = 0, locale = "ja-JP", className = "" }: CalendarProps) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const [month, setMonth] = useState(() => addMonths(value ?? today, 0));
  const [focus, setFocus] = useState<Date>(value ?? today);
  const gridRef = useRef<HTMLDivElement>(null);
  const shouldFocus = useRef(false);

  const disabled = (d: Date) => Boolean((min && d < startOfDay(min)) || (max && d > startOfDay(max)) || isDisabled?.(d));

  const weekdays = useMemo(() => {
    const base = new Date(2023, 0, 1); // 日曜日
    return Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "short" }).format(addDays(base, (i + weekStartsOn) % 7)));
  }, [locale, weekStartsOn]);

  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() - weekStartsOn + 7) % 7;
    return Array.from({ length: 42 }, (_, i) => addDays(first, i - offset));
  }, [month, weekStartsOn]);

  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  });

  function moveFocus(next: Date) {
    shouldFocus.current = true;
    setFocus(next);
    if (next.getMonth() !== month.getMonth() || next.getFullYear() !== month.getFullYear()) setMonth(addMonths(next, 0));
  }

  function onKeyDown(e: KeyboardEvent) {
    const map: Record<string, Date> = {
      ArrowLeft: addDays(focus, -1),
      ArrowRight: addDays(focus, 1),
      ArrowUp: addDays(focus, -7),
      ArrowDown: addDays(focus, 7),
      PageUp: shiftMonth(focus, -1),
      PageDown: shiftMonth(focus, 1),
      Home: addDays(focus, -((focus.getDay() - weekStartsOn + 7) % 7)),
      End: addDays(focus, 6 - ((focus.getDay() - weekStartsOn + 7) % 7)),
    };
    if (map[e.key]) {
      e.preventDefault();
      moveFocus(map[e.key]);
    }
  }

  const title = new Intl.DateTimeFormat(locale, { year: "numeric", month: "long" }).format(month);
  const nav = "rounded p-1.5 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

  return (
    <div className={["w-72 rounded-lg border border-slate-200 bg-white p-3", className].join(" ")}>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="前の月" onClick={() => setMonth(addMonths(month, -1))} className={nav}>‹</button>
        <div aria-live="polite" className="text-sm font-semibold text-slate-900">{title}</div>
        <button type="button" aria-label="次の月" onClick={() => setMonth(addMonths(month, 1))} className={nav}>›</button>
      </div>
      <div ref={gridRef} role="group" aria-label={title} onKeyDown={onKeyDown} className="grid grid-cols-7 gap-y-1 text-center">
        {weekdays.map((w) => (
          <div key={w} aria-hidden="true" className="py-1 text-xs font-medium text-slate-400">{w}</div>
        ))}
        {days.map((d) => {
          const outside = d.getMonth() !== month.getMonth();
          const selected = value !== null && same(d, value);
          const isFocus = same(d, focus);
          return (
            <button
              key={d.toISOString()}
              type="button"
              aria-pressed={selected}
              aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(d)}
              aria-current={same(d, today) ? "date" : undefined}
              tabIndex={isFocus ? 0 : -1}
              disabled={disabled(d)}
              onClick={() => {
                setFocus(d);
                onChange(d);
                if (outside) setMonth(addMonths(d, 0));
              }}
              className={[
                "mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                selected ? "bg-blue-600 font-semibold text-white" : same(d, today) ? "border border-blue-300 text-blue-700" : outside ? "text-slate-300" : "text-slate-700",
                !selected && !disabled(d) ? "hover:bg-slate-100" : "",
                "disabled:cursor-not-allowed disabled:text-slate-300 disabled:line-through",
              ].join(" ")}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
