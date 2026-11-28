/**
 * GaugeChart — 半円の目盛りと針で現在値を示すゲージ、同心円の棒で比べる RadialBarChart、目標線と評価帯の BulletChart（ライブラリ不要）
 *
 * 設計参考: Mantine GaugeChart, Mantine RadialBarChart, Mantine BulletChart
 * - GaugeChart: 左端（min）から右端（max）までの 180° に色帯（bands）を敷き、針を回す。針の動きは reduced-motion で止める
 * - RadialBarChart: 1 項目 1 リング。外側から順に、最大値に対する割合だけ弧を伸ばす。ホバー・凡例のフォーカスで中央に値を出す
 * - BulletChart: 横棒の背景に評価帯（不足・普通・良好など）を濃淡で敷き、実績の細い棒と目標の縦線を重ねる
 * - 角度・弧の計算（gaugeAngle / arcPath / bulletBand）は純粋関数で export。いずれも role="img" と aria-label で値を伝える
 */

import { useState } from "react";

const PALETTE = [
  "#0072B2",
  "#E69F00",
  "#009E73",
  "#D55E00",
  "#CC79A7",
  "#56B4E9",
  "#8C6D00",
  "#000000",
];
const defaultFormat = (v: number) => v.toLocaleString("ja-JP");
const r2 = (n: number) => Math.round(n * 100) / 100;

/** 値を -90°（min）〜 +90°（max）の角度に。範囲外は端に寄せる */
export function gaugeAngle(value: number, min: number, max: number): number {
  if (max <= min) return -90;
  const t = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return -90 + t * 180;
}

/** 12 時の位置から時計回りの角度（度）で表した弧の d 属性 */
export function arcPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const end = Math.min(endDeg, startDeg + 359.99);
  const p = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${r2(cx + r * Math.sin(a))} ${r2(cy - r * Math.cos(a))}`;
  };
  const large = end - startDeg > 180 ? 1 : 0;
  return `M${p(startDeg)}A${r} ${r} 0 ${large} 1 ${p(end)}`;
}

export interface GaugeBand {
  from: number;
  to: number;
  color: string;
  label?: string;
}

export interface GaugeChartProps {
  value: number;
  min?: number;
  max?: number;
  bands?: GaugeBand[];
  label: string;
  formatValue?: (v: number) => string;
  size?: number;
  thickness?: number;
  className?: string;
}

const DEFAULT_BANDS = (min: number, max: number): GaugeBand[] => {
  const s = (max - min) / 3;
  return [
    { from: min, to: min + s, color: "#009E73", label: "良好" },
    { from: min + s, to: min + s * 2, color: "#E69F00", label: "注意" },
    { from: min + s * 2, to: max, color: "#D55E00", label: "危険" },
  ];
};

export function GaugeChart({
  value,
  min = 0,
  max = 100,
  bands,
  label,
  formatValue = defaultFormat,
  size = 240,
  thickness = 18,
  className = "",
}: GaugeChartProps) {
  const list = bands ?? DEFAULT_BANDS(min, max);
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - thickness / 2 - 4;
  const angle = gaugeAngle(value, min, max);
  const band = list.find((b) => value >= b.from && value <= b.to);
  const desc = `${label}: ${formatValue(value)}（${formatValue(min)}〜${formatValue(max)}${band?.label ? `、${band.label}` : ""}）`;
  return (
    <figure
      className={["inline-flex flex-col items-center", className].join(" ")}
    >
      <svg
        viewBox={`0 0 ${size} ${size / 2 + 28}`}
        width={size}
        height={size / 2 + 28}
        role="img"
        aria-label={desc}
        className="block max-w-full"
      >
        <style>{`.gauge-needle{transition:transform .6s cubic-bezier(.2,.8,.2,1)}@media (prefers-reduced-motion: reduce){.gauge-needle{transition:none}}`}</style>
        <path
          d={arcPath(cx, cy, r, -90, 90)}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={thickness}
        />
        {list.map((b, i) => (
          <path
            key={i}
            d={arcPath(
              cx,
              cy,
              r,
              gaugeAngle(b.from, min, max),
              gaugeAngle(b.to, min, max),
            )}
            fill="none"
            stroke={b.color}
            strokeWidth={thickness}
            opacity={band === b ? 1 : 0.55}
          />
        ))}
        <g
          className="gauge-needle"
          style={{
            transform: `rotate(${angle}deg)`,
            transformOrigin: `${cx}px ${cy}px`,
          }}
          aria-hidden
        >
          <path
            d={`M${cx - 4} ${cy}L${cx} ${cy - r + thickness / 2 + 2}L${cx + 4} ${cy}Z`}
            fill="#0f172a"
          />
        </g>
        <circle cx={cx} cy={cy} r="7" fill="#0f172a" />
        <text
          x={cx - r}
          y={cy + 18}
          textAnchor="middle"
          fontSize="11"
          fill="#64748b"
        >
          {formatValue(min)}
        </text>
        <text
          x={cx + r}
          y={cy + 18}
          textAnchor="middle"
          fontSize="11"
          fill="#64748b"
        >
          {formatValue(max)}
        </text>
      </svg>
      <figcaption className="-mt-1 text-center">
        <span className="block text-xl font-semibold tabular-nums text-slate-900">
          {formatValue(value)}
        </span>
        <span className="text-xs text-slate-600">
          {label}
          {band?.label ? ` ・ ${band.label}` : ""}
        </span>
      </figcaption>
    </figure>
  );
}

export interface RadialBarItem {
  label: string;
  value: number;
  /** この項目の最大値（既定は全項目の最大値） */
  max?: number;
  color?: string;
}

export interface RadialBarChartProps {
  title: string;
  data: RadialBarItem[];
  size?: number;
  barSize?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

export function RadialBarChart({
  title,
  data,
  size = 220,
  barSize = 12,
  formatValue = defaultFormat,
  className = "",
}: RadialBarChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const top = Math.max(1, ...data.map((d) => d.value));
  const c = size / 2;
  const gap = 4;
  const outer = c - barSize / 2 - 2;
  const focus = active !== null ? data[active] : null;
  return (
    <figure
      className={[
        "inline-flex flex-col items-center gap-3 sm:flex-row",
        className,
      ].join(" ")}
    >
      <figcaption className="sr-only">{title}</figcaption>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        role="img"
        aria-label={`${title}（同心円の棒グラフ）: ${data.map((d) => `${d.label} ${formatValue(d.value)}`).join("、")}`}
        className="block max-w-full"
      >
        {data.map((d, i) => {
          const r = outer - i * (barSize + gap);
          if (r <= barSize / 2) return null;
          const ratio = Math.min(1, Math.max(0, d.value / (d.max ?? top)));
          const color = d.color ?? PALETTE[i % PALETTE.length];
          return (
            <g
              key={d.label}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
              opacity={active === null || active === i ? 1 : 0.4}
            >
              <circle
                cx={c}
                cy={c}
                r={r}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth={barSize}
              />
              {ratio > 0 && (
                <path
                  d={arcPath(c, c, r, 0, ratio * 360)}
                  fill="none"
                  stroke={color}
                  strokeWidth={barSize}
                  strokeLinecap="round"
                />
              )}
            </g>
          );
        })}
        <text x={c} y={c - 4} textAnchor="middle" fontSize="12" fill="#64748b">
          {focus ? focus.label : title}
        </text>
        {focus && (
          <text
            x={c}
            y={c + 16}
            textAnchor="middle"
            fontSize="16"
            fontWeight="600"
            fill="#0f172a"
          >
            {formatValue(focus.value)}
          </text>
        )}
      </svg>
      <ul className="space-y-1 text-xs">
        {data.map((d, i) => (
          <li key={d.label}>
            <button
              type="button"
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              className="flex items-center gap-2 rounded px-1 text-slate-700 hover:bg-slate-50"
            >
              <span
                aria-hidden
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: d.color ?? PALETTE[i % PALETTE.length] }}
              />
              {d.label}
              <span className="tabular-nums text-slate-500">
                {formatValue(d.value)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export interface BulletRange {
  /** この帯の上限 */
  to: number;
  label: string;
}

/** 値が入る評価帯の番号（どの帯の上限も超えるときは最後の帯） */
export function bulletBand(value: number, ranges: BulletRange[]): number {
  const i = ranges.findIndex((r) => value <= r.to);
  return i < 0 ? ranges.length - 1 : i;
}

export interface BulletChartProps {
  label: string;
  value: number;
  target?: number;
  /** 上限の小さい順に並べた評価帯 */
  ranges: BulletRange[];
  min?: number;
  formatValue?: (v: number) => string;
  color?: string;
  height?: number;
  className?: string;
}

const BAND_SHADES = ["#cbd5e1", "#e2e8f0", "#f1f5f9", "#f8fafc"];

export function BulletChart({
  label,
  value,
  target,
  ranges,
  min = 0,
  formatValue = defaultFormat,
  color = "#0f172a",
  height = 28,
  className = "",
}: BulletChartProps) {
  const W = 400;
  const max = Math.max(ranges[ranges.length - 1]?.to ?? 1, value, target ?? 0);
  const x = (v: number) =>
    ((Math.min(max, Math.max(min, v)) - min) / (max - min || 1)) * W;
  const bi = bulletBand(value, ranges);
  const desc = `${label}: ${formatValue(value)}${target !== undefined ? `（目標 ${formatValue(target)}、達成率 ${Math.round((value / (target || 1)) * 100)}%）` : ""}、評価 ${ranges[bi]?.label ?? "—"}`;
  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="mb-1 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800">{label}</span>
        <span className="tabular-nums text-slate-600">
          {formatValue(value)}
          {target !== undefined && ` / 目標 ${formatValue(target)}`}
          <span className="ml-1 rounded bg-slate-100 px-1 text-slate-700">
            {ranges[bi]?.label}
          </span>
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={desc}
        className="block w-full"
        style={{ height }}
      >
        {ranges.map((r, i) => {
          const from = i === 0 ? min : ranges[i - 1].to;
          return (
            <rect
              key={r.label}
              x={x(from)}
              y={0}
              width={Math.max(0, x(r.to) - x(from))}
              height={height}
              fill={BAND_SHADES[i % BAND_SHADES.length]}
            />
          );
        })}
        <rect
          x={0}
          y={height * 0.33}
          width={x(value)}
          height={height * 0.34}
          fill={color}
        />
        {target !== undefined && (
          <rect
            x={Math.max(0, x(target) - 1.5)}
            y={height * 0.12}
            width={3}
            height={height * 0.76}
            fill="#D55E00"
          />
        )}
      </svg>
      <div
        aria-hidden
        className="mt-0.5 flex justify-between text-[10px] text-slate-500"
      >
        <span>{formatValue(min)}</span>
        <span>{formatValue(max)}</span>
      </div>
    </figure>
  );
}
