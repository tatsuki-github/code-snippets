/**
 * FilterGroup — 1 つ選ぶと他のボタンが隠れ、リセット（×）で全部に戻るフィルターボタン群
 *
 * 設計参考: daisyUI Filter
 * - 未選択のときは全部の選択肢を並べ、選ぶと「×（解除）」と選んだボタンだけが残る（狭い場所で絞り込み状態を見せる）
 * - role="radiogroup" + role="radio"。矢印キー・Home/End で移動（未選択時）、Enter/Space で選ぶ
 * - 解除すると最初の選択肢へフォーカスを戻す（フォーカスが消えた要素に取り残されない）
 * - 表示する選択肢の計算は純粋関数 visibleFilterOptions に分けている
 */

import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface FilterOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

/** 選択中なら選んだものだけ、未選択なら全部を返す */
export function visibleFilterOptions(
  options: FilterOption[],
  value: string | null,
): FilterOption[] {
  if (value === null) return options;
  const hit = options.filter((o) => o.value === value);
  return hit.length ? hit : options;
}

export interface FilterGroupProps {
  options: FilterOption[];
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  "aria-label"?: string;
  resetLabel?: string;
  size?: "sm" | "md";
  className?: string;
}

export function FilterGroup({
  options,
  value,
  defaultValue = null,
  onValueChange,
  "aria-label": ariaLabel,
  resetLabel = "絞り込みを解除",
  size = "md",
  className,
}: FilterGroupProps) {
  const [inner, setInner] = useState<string | null>(defaultValue);
  const selected = value === undefined ? inner : value;
  const visible = visibleFilterOptions(options, selected);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const resetRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<"reset" | "first" | null>(null);

  function change(next: string | null) {
    if (value === undefined) setInner(next);
    onValueChange?.(next);
  }

  // 表示が切り替わった後にフォーカスを移す（押したボタン自体が消える／現れるため）
  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (target === "reset") resetRef.current?.focus();
    if (target === "first")
      refs.current.find((el) => el && !el.disabled)?.focus();
  }, [selected]);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (selected !== null) return;
    const enabled = visible
      .map((o, idx) => (o.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (!enabled.length) return;
    const pos = enabled.indexOf(i);
    let next: number | undefined;
    if (e.key === "ArrowRight" || e.key === "ArrowDown")
      next = enabled[(pos + 1) % enabled.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = enabled[(pos - 1 + enabled.length) % enabled.length];
    else if (e.key === "Home") next = enabled[0];
    else if (e.key === "End") next = enabled[enabled.length - 1];
    if (next === undefined) return;
    e.preventDefault();
    refs.current[next]?.focus();
  }

  const btn = size === "sm" ? "h-7 px-3 text-xs" : "h-9 px-4 text-sm";
  const firstEnabled = visible.findIndex((o) => !o.disabled);

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cx("flex flex-wrap items-center gap-1.5", className)}
    >
      {selected !== null && (
        <button
          ref={resetRef}
          type="button"
          aria-label={resetLabel}
          onClick={() => {
            pendingFocus.current = "first";
            change(null);
          }}
          className={cx(
            "inline-flex items-center justify-center rounded-full border border-slate-300 bg-white font-medium text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
            size === "sm" ? "size-7 text-xs" : "size-9 text-sm",
          )}
        >
          <span aria-hidden="true">✕</span>
        </button>
      )}
      {visible.map((o, i) => {
        const checked = o.value === selected;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={o.disabled}
            tabIndex={selected !== null ? 0 : i === firstEnabled ? 0 : -1}
            onClick={() => {
              if (checked) return;
              pendingFocus.current = "reset";
              change(o.value);
            }}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cx(
              "inline-flex items-center rounded-full border font-medium transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40",
              btn,
              checked
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
