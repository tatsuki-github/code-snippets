/**
 * Meter — 容量・スコアなど「範囲の中の現在量」を表す（進み具合を表す ProgressBar とは別物）
 *
 * 設計参考: Base UI Meter, HeroUI Meter, HTML <meter>
 * - role="meter" と aria-valuenow / min / max / valuetext を持つ。数値の読み上げ文は formatValue で変えられる
 * - low / high / optimum は HTML の <meter> と同じ考え方で「良い・まあまあ・悪い」を判定し、色を変える
 *   （例: ストレージは optimum を低い側にすると、使うほど黄 → 赤になる）
 * - 値は min〜max に収めて幅を出す。ラベルと値の表示は省略可（aria-label だけでもよい）
 */

import { ReactNode, useId } from "react";

export type MeterLevel = "optimum" | "suboptimum" | "poor";

export interface MeterRange {
  min?: number;
  max?: number;
  low?: number;
  high?: number;
  optimum?: number;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/** 範囲の正規化（HTML <meter> と同じ規則で low / high / optimum を min〜max に収める） */
export function normalizeRange({
  min = 0,
  max = 100,
  low,
  high,
  optimum,
}: MeterRange) {
  const hi = Math.max(min, max);
  const l = clamp(low ?? min, min, hi);
  const h = clamp(high ?? hi, l, hi);
  const o = clamp(optimum ?? (min + hi) / 2, min, hi);
  return { min, max: hi, low: l, high: h, optimum: o };
}

/** 値が「良い・まあまあ・悪い」のどれか */
export function meterLevel(value: number, range: MeterRange = {}): MeterLevel {
  const r = normalizeRange(range);
  const v = clamp(value, r.min, r.max);
  const region = (x: number) => (x < r.low ? 0 : x > r.high ? 2 : 1);
  const best = region(r.optimum);
  const at = region(v);
  const distance = Math.abs(best - at);
  return distance === 0 ? "optimum" : distance === 1 ? "suboptimum" : "poor";
}

/** 0〜100 の割合 */
export function meterPercent(value: number, min = 0, max = 100) {
  if (max <= min) return 0;
  return ((clamp(value, min, max) - min) / (max - min)) * 100;
}

const COLOR: Record<MeterLevel, string> = {
  optimum: "bg-emerald-500",
  suboptimum: "bg-amber-500",
  poor: "bg-red-500",
};

export interface MeterProps extends MeterRange {
  value: number;
  label?: ReactNode;
  "aria-label"?: string;
  /** 表示と読み上げに使う文字（例: v => `${v} GB`） */
  formatValue?: (value: number) => string;
  showValue?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function Meter({
  value,
  label,
  "aria-label": ariaLabel,
  formatValue,
  showValue = true,
  size = "md",
  className = "",
  ...range
}: MeterProps) {
  const id = useId();
  const r = normalizeRange(range);
  const level = meterLevel(value, r);
  const pct = meterPercent(value, r.min, r.max);
  const text = formatValue ? formatValue(value) : `${Math.round(pct)}%`;
  const h = size === "sm" ? "h-1.5" : size === "lg" ? "h-3.5" : "h-2.5";
  return (
    <div className={`w-full text-sm ${className}`}>
      {(label || showValue) && (
        <div className="mb-1 flex items-baseline justify-between gap-2">
          {label && (
            <span id={`${id}-label`} className="font-medium text-slate-800">
              {label}
            </span>
          )}
          {showValue && (
            <span className="tabular-nums text-slate-500" aria-hidden="true">
              {text}
            </span>
          )}
        </div>
      )}
      <div
        role="meter"
        aria-valuenow={value}
        aria-valuemin={r.min}
        aria-valuemax={r.max}
        aria-valuetext={text}
        aria-label={label ? undefined : ariaLabel}
        aria-labelledby={label ? `${id}-label` : undefined}
        data-level={level}
        className={`w-full overflow-hidden rounded-full bg-slate-200 ${h}`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${COLOR[level]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
