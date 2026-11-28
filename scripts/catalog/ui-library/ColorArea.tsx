/**
 * ColorArea — 彩度×明度の 2 次元エリアと、色相・不透明度のスライダー（自作カラーピッカーの部品）
 *
 * 設計参考: HeroUI ColorArea, HeroUI ColorSlider, Mantine HueSlider, Mantine AlphaSlider, Mantine ColorInput
 * - 色は HSV（h: 0〜360, s・v: 0〜100）で持ち、hsvToHex／hexToHsv などの変換関数を export する
 * - ColorArea はつまみを role="slider" にし、←→ で彩度、↑↓ で明度（Shift で 10 ずつ）。値は aria-valuetext で読み上げる
 * - HueSlider／AlphaSlider は横長の role="slider"。←→↑↓・PageUp/Down・Home/End に対応
 * - ポインター操作は setPointerCapture でつまみの外までドラッグを追い、離したら解放する
 * - 不透明度の背景はチェッカー柄（CSS グラデーション）で、透明部分が分かるようにする
 */

import { CSSProperties, KeyboardEvent, PointerEvent, useRef } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/* ---------------------------------------------------------------- 変換関数 */

export interface Hsv {
  h: number;
  s: number;
  v: number;
}
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/** HSV（s・v は 0〜100）→ RGB（0〜255） */
export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const S = clamp(s, 0, 100) / 100;
  const V = clamp(v, 0, 100) / 100;
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 60) % 6;
    return Math.round((V - V * S * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return { r: f(5), g: f(3), b: f(1) };
}

/** RGB → HSV */
export function rgbToHsv({ r, g, b }: Rgb): Hsv {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const d = max - Math.min(R, G, B);
  let h = 0;
  if (d) {
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return {
    h: Math.round(h),
    s: Math.round(max ? (d / max) * 100 : 0),
    v: Math.round(max * 100),
  };
}

/** "#rgb" "#rrggbb"（"#rrggbbaa" も可）→ RGB と不透明度（0〜1）。形式が違えば null */
export function hexToRgba(hex: string): (Rgb & { a: number }) | null {
  let s = hex.trim().replace(/^#/, "");
  if (!/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return null;
  if (s.length <= 4) s = [...s].map((c) => c + c).join("");
  const n = (i: number) => parseInt(s.slice(i, i + 2), 16);
  return {
    r: n(0),
    g: n(2),
    b: n(4),
    a: s.length === 8 ? Math.round((n(6) / 255) * 100) / 100 : 1,
  };
}

/** RGB → "#rrggbb"（alpha < 1 なら "#rrggbbaa"） */
export function rgbToHex({ r, g, b }: Rgb, alpha = 1): string {
  const h = (n: number) =>
    clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}${alpha < 1 ? h(alpha * 255) : ""}`;
}

export const hsvToHex = (hsv: Hsv, alpha = 1) => rgbToHex(hsvToRgb(hsv), alpha);

export function hexToHsv(hex: string): Hsv | null {
  const rgb = hexToRgba(hex);
  return rgb ? rgbToHsv(rgb) : null;
}

/** 位置（0〜1）→ 彩度・明度 */
export const pointToSv = (x: number, y: number) => ({
  s: Math.round(clamp(x, 0, 1) * 100),
  v: Math.round((1 - clamp(y, 0, 1)) * 100),
});

export const CHECKER: CSSProperties = {
  backgroundImage:
    "linear-gradient(45deg,#cbd5e1 25%,transparent 25%),linear-gradient(-45deg,#cbd5e1 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#cbd5e1 75%),linear-gradient(-45deg,transparent 75%,#cbd5e1 75%)",
  backgroundSize: "10px 10px",
  backgroundPosition: "0 0,0 5px,5px -5px,-5px 0",
  backgroundColor: "#fff",
};

/* ---------------------------------------------------------- ドラッグの共通部 */

function usePointerDrag(
  onMove: (x: number, y: number) => void,
  onEnd?: () => void,
) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const report = (e: PointerEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    onMove(
      (e.clientX - rect.left) / rect.width,
      (e.clientY - rect.top) / rect.height,
    );
  };
  return {
    ref,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        dragging.current = true;
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          /* 合成イベントでは pointerId が無いことがある */
        }
        report(e);
        e.currentTarget.querySelector<HTMLElement>('[role="slider"]')?.focus();
      },
      onPointerMove: (e: PointerEvent<HTMLDivElement>) =>
        dragging.current && report(e),
      onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
        if (!dragging.current) return;
        dragging.current = false;
        try {
          e.currentTarget.releasePointerCapture?.(e.pointerId);
        } catch {
          /* noop */
        }
        onEnd?.();
      },
      onPointerCancel: () => {
        dragging.current = false;
      },
    },
  };
}

/* ---------------------------------------------------------------- ColorArea */

export interface ColorAreaProps {
  value: Hsv;
  onChange: (value: Hsv) => void;
  onChangeEnd?: (value: Hsv) => void;
  size?: number;
  "aria-label"?: string;
  disabled?: boolean;
  className?: string;
}

export function ColorArea({
  value,
  onChange,
  onChangeEnd,
  size = 200,
  "aria-label": ariaLabel = "彩度と明度",
  disabled,
  className,
}: ColorAreaProps) {
  const latest = useRef(value);
  latest.current = value;
  const { ref, handlers } = usePointerDrag(
    (x, y) => {
      if (disabled) return;
      const next = { ...latest.current, ...pointToSv(x, y) };
      latest.current = next;
      onChange(next);
    },
    () => onChangeEnd?.(latest.current),
  );

  function onKeyDown(e: KeyboardEvent) {
    if (disabled) return;
    const d = e.shiftKey ? 10 : 1;
    const next: Record<string, Partial<Hsv>> = {
      ArrowLeft: { s: value.s - d },
      ArrowRight: { s: value.s + d },
      ArrowUp: { v: value.v + d },
      ArrowDown: { v: value.v - d },
      PageUp: { v: value.v + 10 },
      PageDown: { v: value.v - 10 },
      Home: { s: 0 },
      End: { s: 100 },
    };
    const p = next[e.key];
    if (!p) return;
    e.preventDefault();
    const v = {
      ...value,
      s: clamp(p.s ?? value.s, 0, 100),
      v: clamp(p.v ?? value.v, 0, 100),
    };
    onChange(v);
    onChangeEnd?.(v);
  }

  return (
    <div
      ref={ref}
      {...handlers}
      className={cx(
        "relative touch-none select-none rounded-md",
        disabled ? "opacity-50" : "cursor-crosshair",
        className,
      )}
      style={{
        width: size,
        height: size * 0.75,
        backgroundColor: `hsl(${value.h} 100% 50%)`,
        backgroundImage:
          "linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent)",
      }}
    >
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-roledescription="2 次元スライダー"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value.s}
        aria-valuetext={`彩度 ${value.s}%、明度 ${value.v}%`}
        aria-disabled={disabled || undefined}
        onKeyDown={onKeyDown}
        className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.3)] outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1"
        style={{
          left: `${value.s}%`,
          top: `${100 - value.v}%`,
          backgroundColor: hsvToHex(value),
        }}
      />
    </div>
  );
}

/* --------------------------------------------------------- 横長スライダー */

interface TrackProps {
  value: number;
  max: number;
  onChange: (v: number) => void;
  onChangeEnd?: (v: number) => void;
  label: string;
  valueText: string;
  background: CSSProperties;
  thumbColor: string;
  disabled?: boolean;
  className?: string;
  step?: number;
}

function Track({
  value,
  max,
  onChange,
  onChangeEnd,
  label,
  valueText,
  background,
  thumbColor,
  disabled,
  className,
  step = 1,
}: TrackProps) {
  const latest = useRef(value);
  latest.current = value;
  const { ref, handlers } = usePointerDrag(
    (x) => {
      if (disabled) return;
      latest.current = Math.round(clamp(x, 0, 1) * max);
      onChange(latest.current);
    },
    () => onChangeEnd?.(latest.current),
  );
  function onKeyDown(e: KeyboardEvent) {
    if (disabled) return;
    const d = (e.shiftKey ? 10 : 1) * step;
    const map: Record<string, number> = {
      ArrowLeft: value - d,
      ArrowDown: value - d,
      ArrowRight: value + d,
      ArrowUp: value + d,
      PageDown: value - 10 * step,
      PageUp: value + 10 * step,
      Home: 0,
      End: max,
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    const v = clamp(map[e.key], 0, max);
    onChange(v);
    onChangeEnd?.(v);
  }
  return (
    <div
      ref={ref}
      {...handlers}
      className={cx(
        "relative h-3.5 touch-none select-none rounded-full",
        disabled ? "opacity-50" : "cursor-pointer",
        className,
      )}
      style={background}
    >
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
        aria-orientation="horizontal"
        aria-disabled={disabled || undefined}
        onKeyDown={onKeyDown}
        className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.3)] outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1"
        style={{ left: `${(value / max) * 100}%`, backgroundColor: thumbColor }}
      />
    </div>
  );
}

export interface HueSliderProps {
  value: number;
  onChange: (hue: number) => void;
  onChangeEnd?: (hue: number) => void;
  "aria-label"?: string;
  disabled?: boolean;
  className?: string;
}

export function HueSlider({
  value,
  onChange,
  onChangeEnd,
  "aria-label": label = "色相",
  disabled,
  className,
}: HueSliderProps) {
  return (
    <Track
      value={value}
      max={360}
      onChange={onChange}
      onChangeEnd={onChangeEnd}
      label={label}
      valueText={`${value}度`}
      thumbColor={`hsl(${value} 100% 50%)`}
      disabled={disabled}
      className={className}
      background={{
        backgroundImage:
          "linear-gradient(to right,#f00 0%,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00 100%)",
      }}
    />
  );
}

export interface AlphaSliderProps {
  /** 0〜100（%） */
  value: number;
  onChange: (alpha: number) => void;
  onChangeEnd?: (alpha: number) => void;
  /** 基準の色（"#rrggbb"） */
  color: string;
  "aria-label"?: string;
  disabled?: boolean;
  className?: string;
}

export function AlphaSlider({
  value,
  onChange,
  onChangeEnd,
  color,
  "aria-label": label = "不透明度",
  disabled,
  className,
}: AlphaSliderProps) {
  const rgb = hexToRgba(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const solid = rgbToHex(rgb);
  return (
    <Track
      value={value}
      max={100}
      onChange={onChange}
      onChangeEnd={onChangeEnd}
      label={label}
      valueText={`${value}%`}
      thumbColor={rgbToHex(rgb, value / 100)}
      disabled={disabled}
      className={className}
      background={{
        ...CHECKER,
        backgroundImage: `linear-gradient(to right,${solid}00,${solid}),${CHECKER.backgroundImage}`,
        backgroundSize: `100% 100%,${Array(4).fill("10px 10px").join(",")}`,
        backgroundPosition: `0 0,${CHECKER.backgroundPosition}`,
      }}
    />
  );
}
