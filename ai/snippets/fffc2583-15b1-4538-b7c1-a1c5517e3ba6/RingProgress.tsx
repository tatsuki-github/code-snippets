/**
 * RingProgress — 円形の進捗表示 3 種（RingProgress / SemiCircleProgress / AnimatedCircularProgress）
 *
 * 設計参考: Mantine RingProgress / SemiCircleProgress, daisyUI Radial progress, Magic UI Animated Circular Progress Bar
 * - RingProgress: 複数区間（内訳）を 1 本の輪に積み、中央にラベル。区間にツールチップがあればホバー・フォーカスで表示
 * - SemiCircleProgress: 半円ゲージ。SVG の pathLength=100 を使い、値をそのまま stroke-dasharray にする
 * - AnimatedCircularProgress: 値が変わると requestAnimationFrame で滑らかに動き、中央の % も数え上がる（reduced-motion では即時）
 * - 区間の弧の長さ・開始位置の計算は純粋関数 ringGeometry / sectionArcs に分けている（合計 100% 超は切り詰め）
 */

import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/** 輪の半径と円周（線の太さぶん内側に描く） */
export function ringGeometry(size: number, thickness: number) {
  const radius = Math.max(0, (size - thickness) / 2);
  return { radius, circumference: 2 * Math.PI * radius };
}

export interface RingSection {
  /** 全体に対する割合（%） */
  value: number;
  color: string;
  /** ホバー・フォーカスで出す説明（読み上げにも使う） */
  tooltip?: string;
}

/** 各区間の弧の長さと開始位置（円周上の距離）。合計が 100% を超えた分は切り詰める */
export function sectionArcs(
  sections: { value: number }[],
  circumference: number,
) {
  let used = 0;
  return sections.map((s) => {
    const pct = clamp(s.value, 0, Math.max(0, 100 - used));
    const arc = {
      length: (pct / 100) * circumference,
      offset: (used / 100) * circumference,
      percent: pct,
    };
    used += pct;
    return arc;
  });
}

/** 値を min〜max の割合（0〜100）にする */
export function toPercent(value: number, min = 0, max = 100) {
  if (max <= min) return 0;
  return clamp(((value - min) / (max - min)) * 100, 0, 100);
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* ---------------- RingProgress ---------------- */

export interface RingProgressProps {
  sections: RingSection[];
  size?: number;
  thickness?: number;
  roundCaps?: boolean;
  /** 中央に置く中身 */
  label?: ReactNode;
  /** 区間の無い部分の色 */
  rootColor?: string;
  "aria-label"?: string;
  className?: string;
}

export function RingProgress({
  sections,
  size = 120,
  thickness = 12,
  roundCaps = false,
  label,
  rootColor = "#e2e8f0",
  "aria-label": ariaLabel,
  className,
}: RingProgressProps) {
  const [active, setActive] = useState<number | null>(null);
  const { radius, circumference } = ringGeometry(size, thickness);
  const arcs = sectionArcs(sections, circumference);
  const c = size / 2;
  const summary =
    ariaLabel ?? sections.map((s, i) => s.tooltip ?? `区間${i + 1}`).join("、");

  return (
    <div
      role="group"
      aria-label={summary}
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={c}
          cy={c}
          r={radius}
          fill="none"
          stroke={rootColor}
          strokeWidth={thickness}
          aria-hidden="true"
        />
        {sections.map((s, i) => {
          const arc = arcs[i];
          if (arc.length <= 0) return null;
          const focusable = !!s.tooltip;
          return (
            <circle
              key={i}
              data-ring-section={i}
              cx={c}
              cy={c}
              r={radius}
              fill="none"
              stroke={s.color}
              strokeWidth={thickness}
              strokeLinecap={roundCaps ? "round" : "butt"}
              strokeDasharray={`${arc.length} ${circumference - arc.length}`}
              strokeDashoffset={-arc.offset}
              role={focusable ? "img" : undefined}
              aria-label={focusable ? s.tooltip : undefined}
              aria-hidden={focusable ? undefined : true}
              tabIndex={focusable ? 0 : undefined}
              onMouseEnter={() => focusable && setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => focusable && setActive(i)}
              onBlur={() => setActive(null)}
              className="outline-none transition-opacity motion-reduce:transition-none"
              style={{ opacity: active === null || active === i ? 1 : 0.55 }}
            />
          );
        })}
      </svg>
      {label !== undefined && (
        <div className="absolute inset-0 flex items-center justify-center text-center">
          {label}
        </div>
      )}
      {active !== null && sections[active]?.tooltip && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow"
        >
          {sections[active].tooltip}
        </div>
      )}
    </div>
  );
}

/* ---------------- SemiCircleProgress ---------------- */

export interface SemiCircleProgressProps {
  /** 0〜100 */
  value: number;
  size?: number;
  thickness?: number;
  color?: string;
  emptyColor?: string;
  fillDirection?: "left-to-right" | "right-to-left";
  /** up: 上向きの弧（∩）、down: 下向きの弧（∪） */
  orientation?: "up" | "down";
  label?: ReactNode;
  "aria-label"?: string;
  className?: string;
}

/** 半円の弧のパス（左端→右端） */
export function semiCirclePath(
  size: number,
  thickness: number,
  orientation: "up" | "down",
) {
  const r = (size - thickness) / 2;
  const y = orientation === "up" ? size / 2 : thickness / 2;
  const sweep = orientation === "up" ? 1 : 0;
  return `M ${thickness / 2} ${y} A ${r} ${r} 0 0 ${sweep} ${size - thickness / 2} ${y}`;
}

export function SemiCircleProgress({
  value,
  size = 200,
  thickness = 12,
  color = "#2563eb",
  emptyColor = "#e2e8f0",
  fillDirection = "left-to-right",
  orientation = "up",
  label,
  "aria-label": ariaLabel = "進捗",
  className,
}: SemiCircleProgressProps) {
  const v = clamp(value, 0, 100);
  const height = size / 2 + thickness / 2;
  const d = semiCirclePath(size, thickness, orientation);
  const reverse = fillDirection === "right-to-left";

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      className={cx("relative inline-block", className)}
      style={{ width: size, height }}
    >
      <svg
        width={size}
        height={height}
        viewBox={`0 0 ${size} ${height}`}
        aria-hidden="true"
        style={reverse ? { transform: "scaleX(-1)" } : undefined}
      >
        <path
          d={d}
          fill="none"
          stroke={emptyColor}
          strokeWidth={thickness}
          strokeLinecap="round"
        />
        {v > 0 && (
          <path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${v} 100`}
            className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none"
          />
        )}
      </svg>
      {label !== undefined && (
        <div
          className={cx(
            "absolute inset-x-0 flex justify-center text-center",
            orientation === "up" ? "bottom-0" : "top-1",
          )}
        >
          {label}
        </div>
      )}
    </div>
  );
}

/* ---------------- AnimatedCircularProgress ---------------- */

export interface AnimatedCircularProgressProps {
  value: number;
  min?: number;
  max?: number;
  size?: number;
  thickness?: number;
  primaryColor?: string;
  secondaryColor?: string;
  /** アニメーションの時間（ms）。0 で即時 */
  duration?: number;
  /** 初回表示時に min から動かすか */
  animateOnMount?: boolean;
  /** 中央の表示。省略時は四捨五入した % */
  format?: (percent: number) => ReactNode;
  "aria-label"?: string;
  className?: string;
}

export function AnimatedCircularProgress({
  value,
  min = 0,
  max = 100,
  size = 120,
  thickness = 10,
  primaryColor = "#2563eb",
  secondaryColor = "#e2e8f0",
  duration = 800,
  animateOnMount = true,
  format = (p) => `${Math.round(p)}%`,
  "aria-label": ariaLabel = "進捗",
  className,
}: AnimatedCircularProgressProps) {
  const target = clamp(value, min, max);
  const [shown, setShown] = useState(animateOnMount ? min : target);
  const shownRef = useRef(shown);

  useEffect(() => {
    const from = shownRef.current;
    const to = target;
    if (from === to) return;
    const instant =
      duration <= 0 ||
      typeof requestAnimationFrame !== "function" ||
      prefersReducedMotion();
    if (instant) {
      shownRef.current = to;
      setShown(to);
      return;
    }
    let raf = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      if (start === null) start = now;
      const t = Math.min(1, (now - start) / duration);
      const v = from + (to - from) * easeOutCubic(t);
      shownRef.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  const pct = toPercent(shown, min, max);
  const { radius, circumference } = ringGeometry(size, thickness);
  const c = size / 2;
  const style: CSSProperties = { width: size, height: size };

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(target)}
      className={cx(
        "relative inline-flex items-center justify-center",
        className,
      )}
      style={style}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={c}
          cy={c}
          r={radius}
          fill="none"
          stroke={secondaryColor}
          strokeWidth={thickness}
        />
        <circle
          cx={c}
          cy={c}
          r={radius}
          fill="none"
          stroke={primaryColor}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * circumference} ${circumference}`}
          style={{ opacity: pct > 0 ? 1 : 0 }}
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute text-lg font-semibold tabular-nums text-slate-800"
      >
        {format(pct)}
      </span>
    </div>
  );
}
