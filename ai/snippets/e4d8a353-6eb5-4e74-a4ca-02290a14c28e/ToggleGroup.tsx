/**
 * Toggle / ToggleGroup — 押した状態を保つボタンと、単一選択・複数選択のトグルボタン群
 *
 * 設計参考: shadcn/ui Toggle・ToggleGroup, Material UI ToggleButton・ToggleButtonGroup
 * - Toggle は aria-pressed を持つ単体ボタン（太字・ミュートなど）
 * - ToggleGroup type="multiple" は複数選択（配列）、type="single" は単一選択（未選択に戻せる）
 * - required を付けた single は最後の 1 つを外せない（必ずどれかが選ばれている状態にする）
 * - roving tabindex で ←→・Home/End 移動。選択はしない（Space / Enter で切り替え）
 * - 排他選択だけで「必ず 1 つ」なら SegmentedControl（radiogroup）のほうが適切
 */

import { ButtonHTMLAttributes, KeyboardEvent, ReactNode, useRef, useState } from "react";

interface ToggleProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  size?: "sm" | "md";
}

const SIZE = { sm: "h-8 px-2 text-xs", md: "h-9 px-3 text-sm" } as const;
const base = "inline-flex items-center justify-center gap-1 rounded-md border font-medium outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50";
const look = (on: boolean) => (on ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50");

export function Toggle({ pressed, onPressedChange, size = "md", className = "", ...rest }: ToggleProps) {
  return <button type="button" aria-pressed={pressed} onClick={() => onPressedChange(!pressed)} className={[base, SIZE[size], look(pressed), className].join(" ")} {...rest} />;
}

export interface ToggleOption {
  value: string;
  label: ReactNode;
  /** label がアイコンだけのときの読み上げ名 */
  ariaLabel?: string;
  disabled?: boolean;
}

type GroupBase = { options: ToggleOption[]; "aria-label": string; size?: "sm" | "md"; className?: string };
type SingleProps = GroupBase & { type: "single"; value: string | null; onChange: (v: string | null) => void; required?: boolean };
type MultipleProps = GroupBase & { type: "multiple"; value: string[]; onChange: (v: string[]) => void };

/** 押されたときの次の値（純粋関数） */
export function nextSingle(current: string | null, clicked: string, required = false): string | null {
  if (current === clicked) return required ? current : null;
  return clicked;
}

export function nextMultiple(current: string[], clicked: string, order: string[]): string[] {
  const set = new Set(current);
  if (set.has(clicked)) set.delete(clicked);
  else set.add(clicked);
  return order.filter((v) => set.has(v)); // 表示順で返す
}

export function ToggleGroup(props: SingleProps | MultipleProps) {
  const { options, size = "md", className = "" } = props;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  const isOn = (v: string) => (props.type === "single" ? props.value === v : props.value.includes(v));
  const firstOn = options.findIndex((o) => !o.disabled && isOn(o.value));
  const [focusIndex, setFocusIndex] = useState(firstOn >= 0 ? firstOn : (enabled[0] ?? 0));

  function click(v: string) {
    if (props.type === "single") props.onChange(nextSingle(props.value, v, props.required));
    else
      props.onChange(
        nextMultiple(
          props.value,
          v,
          options.map((o) => o.value)
        )
      );
  }

  function onKeyDown(e: KeyboardEvent) {
    const pos = enabled.indexOf(focusIndex);
    let next: number | undefined;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = enabled[(pos + 1) % enabled.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = enabled[(pos - 1 + enabled.length) % enabled.length];
    else if (e.key === "Home") next = enabled[0];
    else if (e.key === "End") next = enabled[enabled.length - 1];
    if (next === undefined) return;
    e.preventDefault();
    setFocusIndex(next);
    refs.current[next]?.focus();
  }

  return (
    <div role="group" aria-label={props["aria-label"]} onKeyDown={onKeyDown} className={["inline-flex flex-wrap gap-1", className].join(" ")}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          aria-pressed={isOn(o.value)}
          aria-label={o.ariaLabel}
          disabled={o.disabled}
          tabIndex={i === focusIndex ? 0 : -1}
          onFocus={() => setFocusIndex(i)}
          onClick={() => click(o.value)}
          className={[base, SIZE[size], look(isOn(o.value))].join(" ")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
