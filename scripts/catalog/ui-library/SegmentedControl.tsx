/**
 * SegmentedControl — 排他選択のセグメントボタン（ToggleButtonGroup 相当）
 *
 * 設計参考: Material UI ToggleButtonGroup, Vuetify v-btn-toggle
 * - role="radiogroup"、矢印キーで移動
 */

import { KeyboardEvent, ReactNode, useRef } from "react";

export interface Segment {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface SegmentedControlProps {
  segments: Segment[];
  value: string;
  onChange: (value: string) => void;
  size?: "sm" | "md";
  fullWidth?: boolean;
  "aria-label"?: string;
}

export function SegmentedControl({
  segments,
  value,
  onChange,
  size = "md",
  fullWidth,
  "aria-label": ariaLabel,
}: SegmentedControlProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: KeyboardEvent, index: number) {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    for (let step = 1; step <= segments.length; step++) {
      const i = (index + dir * step + segments.length * step) % segments.length;
      if (!segments[i].disabled) {
        onChange(segments[i].value);
        refs.current[i]?.focus();
        return;
      }
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={["inline-flex rounded-lg bg-slate-100 p-1", fullWidth ? "flex w-full" : ""].join(" ")}
    >
      {segments.map((s, i) => {
        const selected = s.value === value;
        return (
          <button
            key={s.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={s.disabled}
            onClick={() => onChange(s.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={[
              "rounded-md font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
              size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-1.5 text-sm",
              fullWidth ? "flex-1" : "",
              selected ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700",
              "disabled:cursor-not-allowed disabled:opacity-40",
            ].join(" ")}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
