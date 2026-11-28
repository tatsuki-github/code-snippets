/**
 * DateTimePicker — 日付と時刻をまとめて選ぶポップアップ（ボタン＋カレンダー＋時・分）
 *
 * 設計参考: Mantine DateTimePicker
 * - ボタンを押すとカレンダー（同梱の Calendar）と時・分の選択を出し、「決定」で確定する
 * - 分は minuteStep 刻み（既定 5 分）。min／max は日時で判定し、範囲外は決定できない
 * - Esc・外側クリックで閉じてボタンへフォーカスを戻す。ポップアップは role="dialog"
 * - 表示形式は Intl.DateTimeFormat（ロケール既定 ja-JP）。clearable で「クリア」を出す
 */

import { useEffect, useId, useRef, useState } from "react";
import { Calendar } from "./Calendar";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 日付部分と時・分を合わせた Date */
export const combineDateTime = (date: Date, hour: number, minute: number) =>
  new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hour,
    minute,
    0,
    0,
  );

/** 分を step 刻みに丸める（切り捨て） */
export const floorToStep = (minute: number, step: number) =>
  step > 0 ? Math.floor(minute / step) * step : minute;

/** 日時を範囲に収める */
export function clampDateTime(d: Date, min?: Date, max?: Date): Date {
  if (min && d < min) return new Date(min);
  if (max && d > max) return new Date(max);
  return d;
}

/** ボタンに出す文言 */
export const formatDateTime = (d: Date, locale = "ja-JP") =>
  new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);

export interface DateTimePickerProps {
  label?: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  min?: Date;
  max?: Date;
  minuteStep?: number;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  locale?: string;
  className?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function DateTimePicker({
  label,
  value,
  onChange,
  min,
  max,
  minuteStep = 5,
  placeholder = "日時を選択",
  clearable = false,
  disabled = false,
  locale = "ja-JP",
  className,
}: DateTimePickerProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draftDate, setDraftDate] = useState<Date | null>(value);
  const [hour, setHour] = useState(value?.getHours() ?? 9);
  const [minute, setMinute] = useState(
    floorToStep(value?.getMinutes() ?? 0, minuteStep),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  function openPopup() {
    setDraftDate(value);
    setHour(value?.getHours() ?? 9);
    setMinute(floorToStep(value?.getMinutes() ?? 0, minuteStep));
    setOpen(true);
  }
  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    dialogRef.current
      ?.querySelector<HTMLButtonElement>('button[tabindex="0"]')
      ?.focus();
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const draft = draftDate ? combineDateTime(draftDate, hour, minute) : null;
  const outOfRange =
    draft !== null && ((min && draft < min) || (max && draft > max));
  const minutes = Array.from(
    { length: Math.ceil(60 / Math.max(1, minuteStep)) },
    (_, i) => i * Math.max(1, minuteStep),
  );
  const select =
    "rounded-md border border-slate-300 bg-white px-2 py-1 text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

  return (
    <div
      ref={rootRef}
      className={cx("relative inline-flex flex-col gap-1", className)}
    >
      {label && (
        <span id={`${id}-label`} className="text-sm font-medium text-slate-800">
          {label}
        </span>
      )}
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-dialog` : undefined}
        aria-labelledby={label ? `${id}-label ${id}-value` : undefined}
        onClick={() => (open ? close() : openPopup())}
        className="inline-flex min-w-56 items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          id={`${id}-value`}
          className={value ? "tabular-nums text-slate-900" : "text-slate-400"}
        >
          {value ? formatDateTime(value, locale) : placeholder}
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-4 text-slate-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <rect x="3" y="4" width="14" height="13" rx="2" />
          <path d="M3 8h14M7 2v4M13 2v4" />
        </svg>
      </button>
      {open && (
        <div
          ref={dialogRef}
          id={`${id}-dialog`}
          role="dialog"
          aria-label={label ? `${label}を選択` : "日時を選択"}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
            }
          }}
          className="absolute left-0 top-full z-20 mt-1 flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-lg"
        >
          <Calendar
            value={draftDate}
            onChange={setDraftDate}
            min={min}
            max={max}
            locale={locale}
            className="border-0 p-0"
          />
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-600">時刻</span>
            <select
              aria-label="時"
              value={hour}
              onChange={(e) => setHour(Number(e.target.value))}
              className={select}
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {pad(h)}
                </option>
              ))}
            </select>
            <span aria-hidden="true">:</span>
            <select
              aria-label="分"
              value={minute}
              onChange={(e) => setMinute(Number(e.target.value))}
              className={select}
            >
              {minutes.map((m) => (
                <option key={m} value={m}>
                  {pad(m)}
                </option>
              ))}
            </select>
          </div>
          {outOfRange && (
            <p role="alert" className="text-xs text-red-600">
              選べる範囲の外の日時です
            </p>
          )}
          <div className="flex justify-end gap-2">
            {clearable && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  close();
                }}
                className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
              >
                クリア
              </button>
            )}
            <button
              type="button"
              disabled={!draft || Boolean(outOfRange)}
              onClick={() => {
                if (!draft) return;
                onChange(draft);
                close();
              }}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              決定
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
