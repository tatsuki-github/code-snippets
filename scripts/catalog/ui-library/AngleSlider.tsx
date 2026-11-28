/**
 * AngleSlider — 円の周りのつまみをドラッグして角度（0〜359°）を選ぶスライダー
 *
 * 設計参考: Mantine AngleSlider
 * - 0° は真上、時計回りに増える。中心からのポインター位置で角度を求め、step 刻みに丸める（angleFromPoint／snapAngle）
 * - role="slider"。→↑ で +step、←↓ で −step（端で一周）、PageUp/Down で ±15°、Home／End で 0° と最大へ
 * - marks で目盛り（ラベル付きも可）を描き、restrictToMarks なら目盛りの角度だけを選べる
 * - ドラッグは setPointerCapture で追い、離したときに onChangeEnd を呼ぶ。中央に現在の角度を出す
 */

import { KeyboardEvent, PointerEvent, ReactNode, useRef } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 角度を 0〜360 未満に */
export const normalizeAngle = (a: number) => ((a % 360) + 360) % 360;

/** 中心 (cx, cy) から見た点 (x, y) の角度（真上が 0°、時計回り） */
export function angleFromPoint(
  cx: number,
  cy: number,
  x: number,
  y: number,
): number {
  return normalizeAngle((Math.atan2(x - cx, cy - y) * 180) / Math.PI);
}

/** step 刻みに丸める（360 は 0 に戻す） */
export function snapAngle(a: number, step: number): number {
  if (step <= 0) return normalizeAngle(a);
  return normalizeAngle(Math.round(a / step) * step);
}

/** 最も近い目盛り（円周上の距離で比べる） */
export function nearestMark(a: number, marks: number[]): number {
  if (marks.length === 0) return normalizeAngle(a);
  const dist = (m: number) => {
    const d = Math.abs(normalizeAngle(a) - normalizeAngle(m));
    return Math.min(d, 360 - d);
  };
  return normalizeAngle(
    marks.reduce((best, m) => (dist(m) < dist(best) ? m : best), marks[0]),
  );
}

/** 角度 → 円周上の座標（size の正方形の中、半径 r） */
export const pointOnCircle = (angle: number, r: number, center: number) => {
  const rad = (angle * Math.PI) / 180;
  return { x: center + r * Math.sin(rad), y: center - r * Math.cos(rad) };
};

export interface AngleMark {
  value: number;
  label?: string;
}

export interface AngleSliderProps {
  value: number;
  onChange: (angle: number) => void;
  onChangeEnd?: (angle: number) => void;
  step?: number;
  size?: number;
  thumbSize?: number;
  marks?: AngleMark[];
  restrictToMarks?: boolean;
  /** 中央の表示。null で出さない */
  formatLabel?: ((angle: number) => ReactNode) | null;
  "aria-label"?: string;
  disabled?: boolean;
  className?: string;
}

export function AngleSlider({
  value,
  onChange,
  onChangeEnd,
  step = 1,
  size = 120,
  thumbSize = 14,
  marks = [],
  restrictToMarks = false,
  formatLabel = (a) => `${a}°`,
  "aria-label": ariaLabel = "角度",
  disabled = false,
  className,
}: AngleSliderProps) {
  const ref = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const latest = useRef(value);
  latest.current = value;
  const markValues = marks.map((m) => normalizeAngle(m.value));

  const resolve = (a: number) =>
    restrictToMarks && markValues.length
      ? nearestMark(a, markValues)
      : snapAngle(a, step);

  function report(e: PointerEvent<HTMLDivElement>) {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const a = resolve(
      angleFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        e.clientX,
        e.clientY,
      ),
    );
    if (a !== latest.current) {
      latest.current = a;
      onChange(a);
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (disabled) return;
    let next: number | null = null;
    if (restrictToMarks && markValues.length) {
      const sorted = [...new Set(markValues)].sort((a, b) => a - b);
      const i = sorted.indexOf(nearestMark(value, sorted));
      if (e.key === "ArrowRight" || e.key === "ArrowUp")
        next = sorted[(i + 1) % sorted.length];
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown")
        next = sorted[(i - 1 + sorted.length) % sorted.length];
      else if (e.key === "Home") next = sorted[0];
      else if (e.key === "End") next = sorted[sorted.length - 1];
    } else {
      const s = Math.max(1, step);
      const map: Record<string, number> = {
        ArrowRight: value + s,
        ArrowUp: value + s,
        ArrowLeft: value - s,
        ArrowDown: value - s,
        PageUp: value + Math.max(s, 15),
        PageDown: value - Math.max(s, 15),
        Home: 0,
        End: 360 - s,
      };
      if (e.key in map) next = snapAngle(map[e.key], s);
    }
    if (next === null) return;
    e.preventDefault();
    onChange(next);
    onChangeEnd?.(next);
  }

  const center = size / 2;
  const r = center - thumbSize / 2 - 2;
  const thumb = pointOnCircle(value, r, center);

  return (
    <div
      ref={ref}
      className={cx(
        "relative shrink-0 touch-none select-none rounded-full bg-slate-100 shadow-inner",
        disabled ? "opacity-50" : "cursor-pointer",
        className,
      )}
      style={{ width: size, height: size }}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        dragging.current = true;
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          /* 合成イベントでは pointerId が無いことがある */
        }
        report(e);
        thumbRef.current?.focus();
      }}
      onPointerMove={(e) => {
        if (dragging.current) report(e);
      }}
      onPointerUp={(e) => {
        if (!dragging.current) return;
        dragging.current = false;
        try {
          e.currentTarget.releasePointerCapture?.(e.pointerId);
        } catch {
          /* noop */
        }
        onChangeEnd?.(latest.current);
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        className="absolute inset-0"
      >
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="#cbd5e1"
          strokeWidth={2}
        />
        <line
          x1={center}
          y1={center}
          x2={thumb.x}
          y2={thumb.y}
          stroke="#2563eb"
          strokeWidth={2}
          strokeLinecap="round"
        />
        <circle cx={center} cy={center} r={3} fill="#2563eb" />
        {marks.map((m) => {
          const a = pointOnCircle(m.value, r - 6, center);
          const b = pointOnCircle(m.value, r + 1, center);
          const t = pointOnCircle(m.value, r - 16, center);
          return (
            <g key={m.value}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#64748b"
                strokeWidth={1.5}
              />
              {m.label && (
                <text
                  x={t.x}
                  y={t.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={10}
                  fill="#64748b"
                >
                  {m.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {formatLabel && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center pt-8 text-sm font-semibold tabular-nums text-slate-700"
        >
          {formatLabel(value)}
        </div>
      )}
      <div
        ref={thumbRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={value}
        aria-valuetext={`${value}度`}
        aria-disabled={disabled || undefined}
        onKeyDown={onKeyDown}
        className="absolute rounded-full border-2 border-white bg-blue-600 shadow outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        style={{
          width: thumbSize,
          height: thumbSize,
          left: thumb.x - thumbSize / 2,
          top: thumb.y - thumbSize / 2,
        }}
      />
    </div>
  );
}
