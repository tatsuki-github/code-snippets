/**
 * ScatterChart — 2 つの量の関係を点で描く散布図と、3 つ目の量を円の大きさで表すバブルチャート（ライブラリ不要）
 *
 * 設計参考: Mantine ScatterChart, Mantine BubbleChart, Recharts ScatterChart
 * - X・Y 軸とも 1・2・5 刻みの切りのよい目盛り。系列ごとに色を分け、凡例ボタンで隠す・戻す（aria-pressed）
 * - 点にホバー、またはグラフにフォーカスして ←→ で点を順に選ぶと、x・y（・z）の値をツールチップに出す
 * - バブルの半径は面積が z に比例するよう平方根で決める（bubbleRadius）
 * - viewBox で描くので幅は親に合わせて伸縮する。読み上げ用の表（sr-only）を必ず出す
 */

import { KeyboardEvent, useState } from "react";

export interface ScatterPoint {
  x: number;
  y: number;
  /** バブルの大きさ（BubbleChart のみ） */
  z?: number;
  label?: string;
}

export interface ScatterSeries {
  name: string;
  points: ScatterPoint[];
  color?: string;
}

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

/** min〜max を含む切りのよい目盛り（1・2・5 × 10^n 刻み） */
export function scatterTicks(min: number, max: number, target = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    if (min === 0) return [0, 1];
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  const raw = (max - min) / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + step * 1e-9; v += step)
    out.push(Number(v.toPrecision(12)));
  if (out[out.length - 1] < max)
    out.push(Number((out[out.length - 1] + step).toPrecision(12)));
  return out;
}

/** 面積が z に比例する半径（zMin〜zMax を rMin〜rMax の面積に写す） */
export function bubbleRadius(
  z: number,
  zMin: number,
  zMax: number,
  rMin = 4,
  rMax = 28,
): number {
  if (zMax <= zMin) return (rMin + rMax) / 2;
  const t = Math.min(1, Math.max(0, (z - zMin) / (zMax - zMin)));
  return Math.sqrt(rMin * rMin + t * (rMax * rMax - rMin * rMin));
}

interface Props {
  title: string;
  series: ScatterSeries[];
  xLabel?: string;
  yLabel?: string;
  zLabel?: string;
  formatX?: (v: number) => string;
  formatY?: (v: number) => string;
  formatZ?: (v: number) => string;
  /** X 軸を 0 から始める（既定はデータの範囲） */
  xFromZero?: boolean;
  yFromZero?: boolean;
  height?: number;
  className?: string;
}

const W = 600;
const PAD = { top: 16, right: 20, bottom: 40, left: 56 };

function XYScatter({
  bubble,
  title,
  series,
  xLabel = "X",
  yLabel = "Y",
  zLabel = "大きさ",
  formatX = defaultFormat,
  formatY = defaultFormat,
  formatZ = defaultFormat,
  xFromZero = false,
  yFromZero = false,
  height = 320,
  className = "",
}: Props & { bubble: boolean }) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [active, setActive] = useState<{ s: number; p: number } | null>(null);
  const colored = series.map((s, i) => ({
    ...s,
    color: s.color ?? PALETTE[i % PALETTE.length],
  }));
  const shownIdx = colored
    .map((s, i) => (hidden.has(s.name) ? -1 : i))
    .filter((i) => i >= 0);
  const all = shownIdx.flatMap((i) => colored[i].points);
  const xs = all.map((p) => p.x).concat(xFromZero ? [0] : []);
  const ys = all.map((p) => p.y).concat(yFromZero ? [0] : []);
  const zs = colored.flatMap((s) => s.points.map((p) => p.z ?? 0));
  const zMin = Math.min(...zs);
  const zMax = Math.max(...zs);
  const xt = scatterTicks(
    xs.length ? Math.min(...xs) : 0,
    xs.length ? Math.max(...xs) : 1,
  );
  const yt = scatterTicks(
    ys.length ? Math.min(...ys) : 0,
    ys.length ? Math.max(...ys) : 1,
  );
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const sx = (v: number) =>
    PAD.left + ((v - xt[0]) / (xt[xt.length - 1] - xt[0] || 1)) * innerW;
  const sy = (v: number) =>
    PAD.top +
    innerH -
    ((v - yt[0]) / (yt[yt.length - 1] - yt[0] || 1)) * innerH;
  const order = shownIdx.flatMap((s) =>
    colored[s].points.map((_, p) => ({ s, p })),
  );

  function onKeyDown(e: KeyboardEvent) {
    if (!order.length) return;
    const at = active
      ? order.findIndex((o) => o.s === active.s && o.p === active.p)
      : -1;
    if (e.key === "ArrowRight") setActive(order[(at + 1) % order.length]);
    else if (e.key === "ArrowLeft")
      setActive(order[(at - 1 + order.length) % order.length]);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  const ap = active ? colored[active.s]?.points[active.p] : undefined;
  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          role="img"
          aria-label={`${title}（${bubble ? "バブルチャート" : "散布図"}。←→ で点ごとの値を確認できます）`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          className="block h-auto w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {yt.map((t) => (
            <g key={`y${t}`}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={sy(t)}
                y2={sy(t)}
                stroke="#e2e8f0"
              />
              <text
                x={PAD.left - 6}
                y={sy(t)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill="#64748b"
              >
                {formatY(t)}
              </text>
            </g>
          ))}
          {xt.map((t) => (
            <g key={`x${t}`}>
              <line
                x1={sx(t)}
                x2={sx(t)}
                y1={PAD.top}
                y2={PAD.top + innerH}
                stroke="#f1f5f9"
              />
              <text
                x={sx(t)}
                y={PAD.top + innerH + 16}
                textAnchor="middle"
                fontSize="11"
                fill="#64748b"
              >
                {formatX(t)}
              </text>
            </g>
          ))}
          <text
            x={PAD.left + innerW / 2}
            y={height - 4}
            textAnchor="middle"
            fontSize="11"
            fill="#475569"
          >
            {xLabel}
          </text>
          <text
            x={12}
            y={PAD.top + innerH / 2}
            textAnchor="middle"
            fontSize="11"
            fill="#475569"
            transform={`rotate(-90 12 ${PAD.top + innerH / 2})`}
          >
            {yLabel}
          </text>
          {shownIdx.map((si) => {
            const s = colored[si];
            return (
              <g key={s.name}>
                {s.points.map((p, pi) => {
                  const on = active?.s === si && active.p === pi;
                  const rad = bubble
                    ? bubbleRadius(p.z ?? 0, zMin, zMax)
                    : on
                      ? 6
                      : 4.5;
                  return (
                    <circle
                      key={pi}
                      cx={sx(p.x)}
                      cy={sy(p.y)}
                      r={rad}
                      fill={s.color}
                      fillOpacity={bubble ? 0.45 : 0.85}
                      stroke={on ? "#0f172a" : bubble ? s.color : "#fff"}
                      strokeWidth={on ? 2 : 1}
                      onPointerEnter={() => setActive({ s: si, p: pi })}
                      onPointerLeave={() => setActive(null)}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
        {ap && active && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 min-w-32 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{
              left: `${Math.min(70, (sx(ap.x) / W) * 100 + 2)}%`,
              top: `${Math.max(0, (sy(ap.y) / height) * 100 - 10)}%`,
            }}
          >
            <p className="mb-1 flex items-center gap-1.5 font-semibold text-slate-900">
              <span
                aria-hidden
                className="h-2 w-2 rounded-full"
                style={{ background: colored[active.s].color }}
              />
              {ap.label ?? colored[active.s].name}
            </p>
            <p className="text-slate-700">
              {xLabel}:{" "}
              <span className="font-medium tabular-nums">{formatX(ap.x)}</span>
            </p>
            <p className="text-slate-700">
              {yLabel}:{" "}
              <span className="font-medium tabular-nums">{formatY(ap.y)}</span>
            </p>
            {bubble && (
              <p className="text-slate-700">
                {zLabel}:{" "}
                <span className="font-medium tabular-nums">
                  {formatZ(ap.z ?? 0)}
                </span>
              </p>
            )}
          </div>
        )}
      </div>
      {colored.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {colored.map((s) => (
            <button
              key={s.name}
              type="button"
              aria-pressed={!hidden.has(s.name)}
              onClick={() => {
                setActive(null);
                setHidden((h) => {
                  const next = new Set(h);
                  if (next.has(s.name)) next.delete(s.name);
                  else next.add(s.name);
                  return next;
                });
              }}
              className={[
                "flex items-center gap-1.5 rounded px-2 py-0.5 text-xs hover:bg-slate-100",
                hidden.has(s.name)
                  ? "text-slate-400 line-through"
                  : "text-slate-700",
              ].join(" ")}
            >
              <span
                aria-hidden
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: hidden.has(s.name) ? "#cbd5e1" : s.color }}
              />
              {s.name}
            </button>
          ))}
        </div>
      )}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">系列</th>
            <th scope="col">名前</th>
            <th scope="col">{xLabel}</th>
            <th scope="col">{yLabel}</th>
            {bubble && <th scope="col">{zLabel}</th>}
          </tr>
        </thead>
        <tbody>
          {colored.flatMap((s) =>
            s.points.map((p, i) => (
              <tr key={`${s.name}-${i}`}>
                <th scope="row">{s.name}</th>
                <td>{p.label ?? "—"}</td>
                <td>{formatX(p.x)}</td>
                <td>{formatY(p.y)}</td>
                {bubble && <td>{formatZ(p.z ?? 0)}</td>}
              </tr>
            )),
          )}
        </tbody>
      </table>
    </figure>
  );
}

export type ScatterChartProps = Omit<Props, "zLabel" | "formatZ">;

export function ScatterChart(props: ScatterChartProps) {
  return <XYScatter bubble={false} {...props} />;
}

export function BubbleChart(props: Props) {
  return <XYScatter bubble {...props} />;
}
