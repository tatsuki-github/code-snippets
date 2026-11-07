/**
 * DatePicker — 入力欄 + カレンダーのポップアップで日付を選ぶ
 *
 * 設計参考: Material UI DatePicker, Vuetify v-date-input, shadcn/ui Date Picker
 * - 同梱の Calendar.tsx を使用。YYYY-MM-DD の手入力にも対応（不正値は確定しない）
 * - 外側クリック・Esc で閉じる。選択後は入力欄へフォーカスを戻す
 */

import { useEffect, useId, useRef, useState } from "react";
import { Calendar } from "./Calendar";

interface DatePickerProps {
  value: Date | null;
  onChange: (date: Date | null) => void;
  label?: string;
  min?: Date;
  max?: Date;
  placeholder?: string;
  className?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const formatDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const dayOnly = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const COMPLETE = /^\d{4}[-/]\d{2}[-/]\d{2}$/;

export function parseDate(text: string): Date | null {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
}

export function DatePicker({ value, onChange, label, min, max, placeholder = "YYYY-MM-DD", className = "" }: DatePickerProps) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value ? formatDate(value) : "");

  useEffect(() => setText(value ? formatDate(value) : ""), [value]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const outOfRange = (d: Date) => (min !== undefined && dayOnly(d) < dayOnly(min)) || (max !== undefined && dayOnly(d) > dayOnly(max));
  const parsed = text === "" ? null : parseDate(text);
  const invalid = text !== "" && (parsed === null || outOfRange(parsed)); // 手入力でも min / max の範囲外は受け付けない

  return (
    <div ref={rootRef} className={["relative inline-block", className].join(" ")}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          value={text}
          placeholder={placeholder}
          inputMode="numeric"
          aria-invalid={invalid}
          onChange={(e) => {
            setText(e.target.value);
            // 入力途中（例: 2026-02-3）を別の日付として確定しないよう、完全な形式になったときだけ反映する
            const d = COMPLETE.test(e.target.value.trim()) ? parseDate(e.target.value) : null;
            if (d && !outOfRange(d)) onChange(d);
            else if (e.target.value === "") onChange(null);
          }}
          onBlur={() => {
            // 離脱時は 2026-2-3 のような省略形も受け付け、解釈できなければ直前の値へ戻す
            const d = parseDate(text);
            if (d && !outOfRange(d)) {
              if (!value || formatDate(d) !== formatDate(value)) onChange(d);
            } else setText(value ? formatDate(value) : "");
          }}
          className={["w-44 rounded-md border px-3 py-2 pr-10 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2", invalid ? "border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-blue-500 focus:ring-blue-500"].join(" ")}
        />
        <button type="button" aria-label="カレンダーを開く" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="absolute inset-y-0 right-0 px-3 text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500">
          📅
        </button>
      </div>
      {open && (
        <div role="dialog" aria-label="日付を選択" className="absolute left-0 z-30 mt-1 shadow-lg">
          <Calendar
            value={value}
            min={min}
            max={max}
            onChange={(d) => {
              onChange(d);
              setOpen(false);
              inputRef.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}
