/**
 * NumberInput — ＋／− ボタン付き数値入力（範囲・ステップ・長押し非対応の軽量版）
 *
 * 設計参考: Material UI Input(number), Vuetify v-number-input
 * - 入力途中の空文字を許容し、blur 時に範囲へ丸める
 */

import { useEffect, useId, useState } from "react";

interface NumberInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  disabled?: boolean;
  className?: string;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function NumberInput({
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  label,
  disabled,
  className = "",
}: NumberInputProps) {
  const id = useId();
  const [text, setText] = useState(String(value));

  useEffect(() => setText(String(value)), [value]);

  function commit(raw: string) {
    const n = Number(raw);
    const next = raw.trim() === "" || Number.isNaN(n) ? value : clamp(n, min, max);
    setText(String(next));
    if (next !== value) onChange(next);
  }

  const btn =
    "flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </label>
      )}
      <div className="inline-flex items-stretch overflow-hidden rounded-md border border-slate-300 bg-white shadow-sm">
        <button
          type="button"
          aria-label="減らす"
          disabled={disabled || value <= min}
          onClick={() => commit(String(value - step))}
          className={btn}
        >
          −
        </button>
        <input
          id={id}
          inputMode="decimal"
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              commit(String(value + step));
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              commit(String(value - step));
            } else if (e.key === "Enter") commit(text);
          }}
          className="w-16 border-x border-slate-300 text-center text-sm tabular-nums text-slate-900 focus:outline-none disabled:bg-slate-50"
        />
        <button
          type="button"
          aria-label="増やす"
          disabled={disabled || value >= max}
          onClick={() => commit(String(value + step))}
          className={btn}
        >
          ＋
        </button>
      </div>
    </div>
  );
}
