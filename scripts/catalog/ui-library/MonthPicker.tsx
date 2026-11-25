/**
 * MonthPicker — 年月（YYYY-MM）または年（YYYY）を選ぶピッカー（月次レポート・請求月・決算年度）
 *
 * 設計参考: Ant Design DatePicker(picker="month" / "year"), Material UI DatePicker(views=["year","month"])
 * - 月モードは年を ‹ › で切り替えて 12 か月のグリッドから選ぶ。年モードは 12 年ずつのグリッド
 * - min / max（"YYYY-MM" または "YYYY"）の範囲外は選べない。年送りも範囲の外へは進めない
 * - グリッドは ←→↑↓（4 列）・Home/End・PageUp/PageDown（年送り）で移動し、Enter で確定、Esc で閉じる
 * - 値は文字列のまま扱う（Date に変換しないのでタイムゾーンで月がずれない）
 */

import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";

type Mode = "month" | "year";

/** "2026-03" → { y: 2026, m: 3 }。不正なら null */
export function parseYm(v: string | null | undefined): { y: number; m: number } | null {
  const hit = /^(\d{4})(?:-(\d{2}))?$/.exec(v ?? "");
  if (!hit) return null;
  const m = hit[2] ? Number(hit[2]) : 1;
  return m >= 1 && m <= 12 ? { y: Number(hit[1]), m } : null;
}

export const formatYm = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

/** min/max の範囲内か（比較は文字列の辞書順で正しい） */
export function inRange(v: string, min?: string, max?: string): boolean {
  const len = v.length;
  return (!min || v >= min.slice(0, len)) && (!max || v <= max.slice(0, len));
}

interface MonthPickerProps {
  value: string | null;
  onChange: (v: string) => void;
  label: string;
  mode?: Mode;
  min?: string;
  max?: string;
  /** 表示形式（既定: 2026年3月 / 2026年） */
  format?: (v: string) => string;
}

const defaultFormat = (v: string) => {
  const p = parseYm(v);
  if (!p) return v;
  return v.length === 4 ? `${p.y}年` : `${p.y}年${p.m}月`;
};

export function MonthPicker({ value, onChange, label, mode = "month", min, max, format = defaultFormat }: MonthPickerProps) {
  const id = useId();
  const now = new Date();
  const parsed = parseYm(value);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(parsed?.y ?? now.getFullYear()); // 月モードで表示中の年
  const [focus, setFocus] = useState(0); // グリッド内の位置 0..11
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const decadeStart = Math.floor(year / 12) * 12;

  const cells = Array.from({ length: 12 }, (_, i) => (mode === "month" ? formatYm(year, i + 1) : String(decadeStart + i)));

  useEffect(() => {
    if (!open) return;
    gridRef.current?.querySelectorAll<HTMLButtonElement>("button")[focus]?.focus();
  }, [open, focus, year]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function openPanel() {
    const y = parsed?.y ?? now.getFullYear();
    setYear(y);
    setFocus(mode === "month" ? (parsed?.m ?? now.getMonth() + 1) - 1 : y - Math.floor(y / 12) * 12);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  const step = mode === "month" ? 1 : 12;
  const canPrev = !min || Number(min.slice(0, 4)) < (mode === "month" ? year : decadeStart);
  const canNext = !max || Number(max.slice(0, 4)) > (mode === "month" ? year : decadeStart + 11);

  function shiftYear(delta: number) {
    if ((delta < 0 && !canPrev) || (delta > 0 && !canNext)) return;
    setYear((y) => y + delta * step);
  }

  function onGridKeyDown(e: KeyboardEvent) {
    const move = (to: number) => {
      if (to < 0) {
        if (!canPrev) return;
        shiftYear(-1);
        setFocus(to + 12);
      } else if (to > 11) {
        if (!canNext) return;
        shiftYear(1);
        setFocus(to - 12);
      } else setFocus(to);
    };
    if (e.key === "ArrowRight") move(focus + 1);
    else if (e.key === "ArrowLeft") move(focus - 1);
    else if (e.key === "ArrowDown") move(focus + 4);
    else if (e.key === "ArrowUp") move(focus - 4);
    else if (e.key === "Home") setFocus(0);
    else if (e.key === "End") setFocus(11);
    else if (e.key === "PageUp") shiftYear(-1);
    else if (e.key === "PageDown") shiftYear(1);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
  }

  const title = mode === "month" ? `${year}年` : `${decadeStart}〜${decadeStart + 11}年`;
  const nav = "flex h-8 w-8 items-center justify-center rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30";

  return (
    <div ref={rootRef} className="relative inline-block">
      <label htmlFor={`${id}-btn`} className="mb-1 block text-sm font-medium text-slate-800">
        {label}
      </label>
      <button
        ref={buttonRef}
        id={`${id}-btn`}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPanel())}
        className="flex w-48 items-center justify-between rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <span className={value ? "text-slate-900" : "text-slate-400"}>{value ? format(value) : mode === "month" ? "年月を選択" : "年を選択"}</span>
        <span aria-hidden className="text-slate-400">
          📅
        </span>
      </button>
      {open && (
        <div role="dialog" aria-label={label} className="absolute left-0 z-50 mt-1 w-64 rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label={mode === "month" ? "前の年" : "前の 12 年"} disabled={!canPrev} onClick={() => shiftYear(-1)} className={nav}>
              ‹
            </button>
            <span aria-live="polite" className="text-sm font-semibold text-slate-900">
              {title}
            </span>
            <button type="button" aria-label={mode === "month" ? "次の年" : "次の 12 年"} disabled={!canNext} onClick={() => shiftYear(1)} className={nav}>
              ›
            </button>
          </div>
          <div ref={gridRef} role="grid" aria-label={title} onKeyDown={onGridKeyDown} className="grid grid-cols-4 gap-1">
            {cells.map((v, i) => {
              const selected = v === value;
              const disabled = !inRange(v, min, max);
              return (
                <button
                  key={v}
                  type="button"
                  role="gridcell"
                  aria-selected={selected}
                  disabled={disabled}
                  tabIndex={i === focus ? 0 : -1}
                  onClick={() => {
                    onChange(v);
                    close();
                  }}
                  className={[
                    "rounded py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:text-slate-300",
                    selected ? "bg-blue-600 font-medium text-white" : "text-slate-700 hover:bg-slate-100",
                  ].join(" ")}
                >
                  {mode === "month" ? `${i + 1}月` : v}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
