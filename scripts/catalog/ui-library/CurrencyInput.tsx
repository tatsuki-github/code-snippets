/**
 * CurrencyInput — 金額入力（3 桁区切りの表示・全角数字の変換・範囲の検証）
 *
 * 設計参考: react-number-format の NumericFormat, Stripe Dashboard の金額入力
 * - 入力中も 3 桁区切りを付け、カーソル位置は「左から何桁目の数字か」で保つ（区切りが増減してもずれない）
 * - 全角数字・全角マイナス・「，」「．」を半角へ。貼り付けた「¥1,234円」も数値として読む
 * - 値は number | null で受け渡す（空欄は null）。decimals で小数の桁数、allowNegative で負数を許可
 */

import { ChangeEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

/** 入力文字列を数値の文字列（"-1234.5" など）に正規化する。数字が無ければ "" */
export function normalizeNumeric(input: string, decimals = 0, allowNegative = false): string {
  const s = input.replace(/[０-９．，－ー−]/g, (c) => ({ "．": ".", "，": ",", "－": "-", "ー": "-", "−": "-" })[c] ?? String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const negative = allowNegative && /^\s*[-(]|^\s*[¥$€]?\s*-/.test(s);
  let digits = s.replace(/[^\d.]/g, "");
  const dot = digits.indexOf(".");
  if (dot !== -1) digits = decimals > 0 ? digits.slice(0, dot + 1) + digits.slice(dot + 1).replace(/\./g, "").slice(0, decimals) : digits.slice(0, dot);
  digits = digits.replace(/^0+(?=\d)/, "");
  if (digits === "" || digits === ".") return negative ? "-" : "";
  return (negative ? "-" : "") + (digits.startsWith(".") ? `0${digits}` : digits);
}

/** "-1234.5" → "-1,234.5"。入力途中の末尾の "." は残す */
export function groupDigits(numeric: string): string {
  const [int = "", frac] = numeric.split(".");
  const sign = int.startsWith("-") ? "-" : "";
  const body = int.replace("-", "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return sign + body + (frac !== undefined ? `.${frac}` : "");
}

export const formatAmount = (value: number | null, decimals = 0) =>
  value === null ? "" : groupDigits(value.toFixed(decimals).replace(decimals > 0 ? /\.?0+$/ : /$^/, ""));

interface CurrencyInputProps {
  value: number | null;
  onChange: (value: number | null) => void;
  label?: string;
  /** 前に付ける記号（既定 ¥）。後ろに付けるなら suffix */
  prefix?: string;
  suffix?: string;
  decimals?: number;
  allowNegative?: boolean;
  min?: number;
  max?: number;
  className?: string;
}

export function CurrencyInput({ value, onChange, label, prefix = "¥", suffix, decimals = 0, allowNegative = false, min, max, className = "" }: CurrencyInputProps) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(() => formatAmount(value, decimals));
  const caret = useRef<number | null>(null);
  const [touched, setTouched] = useState(false);

  // 外から value が変わったら表示を合わせる（入力中の "1,234." のような途中表記は保つ）
  useEffect(() => {
    const current = normalizeNumeric(text, decimals, allowNegative);
    const parsed = current === "" || current === "-" ? null : Number(current);
    if (parsed !== value) setText(formatAmount(value, decimals));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals]);

  useLayoutEffect(() => {
    if (caret.current === null || !ref.current || document.activeElement !== ref.current) return;
    // caret.current 個目の数字の直後にカーソルを置く
    let seen = 0;
    let pos = 0;
    while (pos < text.length && seen < caret.current) {
      if (/[\d.-]/.test(text[pos]!)) seen++;
      pos++;
    }
    ref.current.setSelectionRange(pos, pos);
    caret.current = null;
  }, [text]);

  const onInput = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const before = raw.slice(0, e.target.selectionStart ?? raw.length);
    caret.current = normalizeNumeric(before, decimals, allowNegative).length;
    const numeric = normalizeNumeric(raw, decimals, allowNegative);
    setText(groupDigits(numeric));
    const n = numeric === "" || numeric === "-" || numeric.endsWith(".") ? (numeric.endsWith(".") ? Number(numeric.slice(0, -1)) : null) : Number(numeric);
    onChange(n === null || Number.isNaN(n) ? null : n);
  };

  const outOfRange = value !== null && ((min !== undefined && value < min) || (max !== undefined && value > max));
  const error = touched && outOfRange ? `${min !== undefined ? formatAmount(min, decimals) : ""}〜${max !== undefined ? formatAmount(max, decimals) : ""} の範囲で入力してください` : "";

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </label>
      )}
      <div className={`flex items-center rounded-md border bg-white px-3 shadow-sm focus-within:ring-2 ${error ? "border-red-400 focus-within:ring-red-500" : "border-slate-300 focus-within:ring-blue-500"}`}>
        {prefix && <span className="mr-1 text-sm text-slate-500">{prefix}</span>}
        <input
          ref={ref}
          id={id}
          inputMode={decimals > 0 ? "decimal" : "numeric"}
          autoComplete="off"
          value={text}
          onChange={onInput}
          onBlur={() => {
            setTouched(true);
            setText(formatAmount(value, decimals));
          }}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className="w-full border-0 bg-transparent py-2 text-right text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-0"
        />
        {suffix && <span className="ml-1 text-sm text-slate-500">{suffix}</span>}
      </div>
      {error && (
        <p id={`${id}-err`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
