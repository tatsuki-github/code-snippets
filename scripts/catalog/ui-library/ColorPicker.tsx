/**
 * ColorPicker — スウォッチ + HEX 入力 + ネイティブカラーピッカー
 *
 * 設計参考: Vuetify v-color-picker(swatches), Material UI 系カラー入力
 * - 不正な HEX は確定せず、blur で直前の値へ戻す
 */

import { useEffect, useId, useState } from "react";

interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  swatches?: string[];
  label?: string;
  className?: string;
}

const DEFAULT_SWATCHES = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899", "#64748b", "#0f172a"];

export const normalizeHex = (raw: string): string | null => {
  const m = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(m)) return "#" + m.split("").map((c) => c + c).join("").toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(m)) return "#" + m.toLowerCase();
  return null;
};

export function ColorPicker({ value, onChange, swatches = DEFAULT_SWATCHES, label, className = "" }: ColorPickerProps) {
  const id = useId();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        <input type="color" aria-label="カラーピッカー" value={normalizeHex(value) ?? "#000000"} onChange={(e) => onChange(e.target.value)} className="h-9 w-9 cursor-pointer rounded border border-slate-300 bg-white p-0.5" />
        <input
          id={id}
          value={text}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
          }}
          onBlur={() => setText(value)}
          aria-invalid={normalizeHex(text) === null}
          className="w-28 rounded-md border border-slate-300 px-2 py-1.5 font-mono text-sm uppercase text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      <div role="radiogroup" aria-label="スウォッチ" className="mt-3 flex flex-wrap gap-2">
        {swatches.map((c) => {
          const selected = normalizeHex(value) === normalizeHex(c);
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={c}
              onClick={() => onChange(c)}
              style={{ backgroundColor: c }}
              className={["h-7 w-7 rounded-full ring-offset-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500", selected ? "ring-2 ring-slate-900" : "hover:scale-110"].join(" ")}
            />
          );
        })}
      </div>
    </div>
  );
}
