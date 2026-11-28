/**
 * AreaChart — 推移を面で描く面グラフ（重ね・積み上げ・100% 積み上げ・グラデーション）と、棒＋線＋面を 1 つの軸に重ねる CompositeChart（ライブラリ不要）
 *
 * 設計参考: Mantine AreaChart, Mantine CompositeChart, Recharts ComposedChart
 * - type="default" は各系列を 0 から重ねる。"stacked" は積み上げ、"percent" は各位置の合計を 100% にした積み上げ（stackSeries は純粋関数で export）
 * - gradient で面を上から下へ薄くする。curve="smooth" で行き過ぎない滑らかな曲線（smoothPath）
 * - CompositeChart は系列ごとに type（bar / line / area）を選ぶ。棒は同じ位置に横並び、線と面は棒の上に重ねる
 * - ホバー・←→ でその位置の全系列の値をツールチップに。凡例で系列を隠す・戻す（aria-pressed）。読み上げ用の表付き
 */

import { KeyboardEvent, ReactNode, useId, useState } from "react";

export interface AreaSeries {
  name: string;
  values: (number | null)[];
  color?: string;
}

export interface CompositeSeries extends AreaSeries {
  type: "bar" | "line" | "area";
}

export type StackMode = "default" | "stacked" | "percent";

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

/** 系列ごと・位置ごとの [下端, 上端]。default では null を欠損のまま返す。積み上げでは負の値と null を 0 とみなす */
export function stackSeries(
  values: (number | null)[][],
  mode: StackMode,
): ([number, number] | null)[][] {
  const n = Math.max(0, ...values.map((v) => v.length));
  if (mode === "default")
    return values.map((s) =>
      Array.from({ length: n }, (_, i) =>
        s[i] === null || s[i] === undefined ? null : [0, s[i] as number],
      ),
    );
  const totals = Array.from({ length: n }, (_, i) =>
    values.reduce((a, s) => a + Math.max(0, s[i] ?? 0), 0),
  );
  const acc = Array(n).fill(0);
  return values.map((s) =>
    Array.from({ length: n }, (_, i) => {
      let v = Math.max(0, s[i] ?? 0);
      if (mode === "percent") v = totals[i] > 0 ? (v / totals[i]) * 100 : 0;
      const lo = acc[i];
      acc[i] += v;
      return [round(lo), round(acc[i])] as [number, number];
    }),
  );
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** 点列の d 属性。smooth はそれぞれの区間の y 範囲を超えない 3 次ベジェ */
export function smoothPath(
  pts: [number, number][],
  smooth = false,
  move = true,
): string {
  if (!pts.length) return "";
  let d = `${move ? "M" : "L"}${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (!smooth) {
      d += `L${x1} ${y1}`;
      continue;
    }
    const prev = pts[i - 2] ?? pts[i - 1];
    const next = pts[i + 1] ?? pts[i];
    const lo = Math.min(y0, y1);
    const hi = Math.max(y0, y1);
    const clamp = (v: number) => Math.min(hi, Math.max(lo, v));
    const c1y = clamp(y0 + (y1 - prev[1]) / 6);
    const c2y = clamp(y1 - (next[1] - y0) / 6);
    d += `C${x0 + (x1 - x0) / 3} ${c1y} ${x1 - (x1 - x0) / 3} ${c2y} ${x1} ${y1}`;
  }
  return d;
}

function niceTicks(min: number, max: number, target = 5): number[] {
  if (min === max) {
    if (min === 0) return [0, 1];
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  const raw = (max - min) / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 1e-9; v += step)
    out.push(Number(v.toPrecision(12)));
  if (out[out.length - 1] < max)
    out.push(Number((out[out.length - 1] + step).toPrecision(12)));
  return out;
}

const W = 640;
const PAD = { top: 12, right: 12, bottom: 28, left: 52 };

interface Scales {
  x: (i: number) => number;
  y: (v: number) => number;
  band: number;
  baseY: number;
  active: number | null;
  gid: string;
}

interface FrameProps {
  kindLabel: string;
  title: string;
  labels: string[];
  series: (AreaSeries & { color: string })[];
  hidden: Set<string>;
  setHidden: (f: (h: Set<string>) => Set<string>) => void;
  extent: number[];
  height: number;
  formatValue: (v: number) => string;
  tooltipValue?: (s: string, i: number) => string;
  /** 棒がある時は点を帯の中央に、無い時も同じ（端が切れないよう帯の中央に置く） */
  plot: (s: Scales) => ReactNode;
  defs?: (gid: string) => ReactNode;
  className: string;
}

function Frame({
  kindLabel,
  title,
  labels,
  series,
  hidden,
  setHidden,
  extent,
  height,
  formatValue,
  tooltipValue,
  plot,
  defs,
  className,
}: FrameProps) {
  const gid = `ac${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [active, setActive] = useState<number | null>(null);
  const n = labels.length;
  const ticks = niceTicks(Math.min(0, ...extent), Math.max(0, ...extent));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const y = (v: number) =>
    PAD.top + innerH - ((v - lo) / (hi - lo || 1)) * innerH;
  const band = innerW / Math.max(1, n);
  const x = (i: number) => PAD.left + band * i + band / 2;
  const every = Math.max(1, Math.ceil((n * 56) / innerW));
  const shown = series.filter((s) => !hidden.has(s.name));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const i = Math.floor(
      (((e.clientX - rect.left) / rect.width) * W - PAD.left) / band,
    );
    setActive(i >= 0 && i < n ? i : null);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (!n) return;
    if (e.key === "ArrowRight")
      setActive((a) => Math.min(n - 1, (a ?? -1) + 1));
    else if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? n) - 1));
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          role="img"
          aria-label={`${title}（${kindLabel}。←→ で値を確認できます）`}
          tabIndex={0}
          onPointerMove={onMove}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          className="block h-auto w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {defs && <defs>{defs(gid)}</defs>}
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke={t === 0 ? "#94a3b8" : "#e2e8f0"}
              />
              <text
                x={PAD.left - 6}
                y={y(t)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill="#64748b"
              >
                {formatValue(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            i % every === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fill="#64748b"
              >
                {l}
              </text>
            ) : null,
          )}
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke="#94a3b8"
              strokeDasharray="3 3"
            />
          )}
          {plot({ x, y, band, baseY: y(Math.max(lo, 0)), active, gid })}
        </svg>
        {active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 min-w-32 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{
              top: PAD.top,
              left: `${Math.min(70, (x(active) / W) * 100 + 2)}%`,
            }}
          >
            <p className="mb-1 font-semibold text-slate-900">
              {labels[active]}
            </p>
            {shown.map((s) => (
              <p
                key={s.name}
                className="flex items-center justify-between gap-3 text-slate-700"
              >
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="h-2 w-2 rounded-full"
                    style={{ background: s.color }}
                  />
                  {s.name}
                </span>
                <span className="font-medium tabular-nums">
                  {tooltipValue
                    ? tooltipValue(s.name, active)
                    : s.values[active] === null ||
                        s.values[active] === undefined
                      ? "—"
                      : formatValue(s.values[active] as number)}
                </span>
              </p>
            ))}
          </div>
        )}
      </div>
      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {series.map((s) => (
            <button
              key={s.name}
              type="button"
              aria-pressed={!hidden.has(s.name)}
              onClick={() =>
                setHidden((h) => {
                  const next = new Set(h);
                  if (next.has(s.name)) next.delete(s.name);
                  else next.add(s.name);
                  return next;
                })
              }
              className={[
                "flex items-center gap-1.5 rounded px-2 py-0.5 text-xs hover:bg-slate-100",
                hidden.has(s.name)
                  ? "text-slate-400 line-through"
                  : "text-slate-700",
              ].join(" ")}
            >
              <span
                aria-hidden
                className="h-2.5 w-2.5 rounded-sm"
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
            <th scope="col">項目</th>
            {series.map((s) => (
              <th key={s.name} scope="col">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((l, i) => (
            <tr key={i}>
              <th scope="row">{l}</th>
              {series.map((s) => (
                <td key={s.name}>
                  {s.values[i] === null || s.values[i] === undefined
                    ? "—"
                    : formatValue(s.values[i] as number)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

const withColor = <T extends AreaSeries>(series: T[]) =>
  series.map((s, i) => ({
    ...s,
    color: s.color ?? PALETTE[i % PALETTE.length],
  }));

export interface AreaChartProps {
  title: string;
  labels: string[];
  series: AreaSeries[];
  type?: StackMode;
  gradient?: boolean;
  curve?: "linear" | "smooth";
  /** 面の濃さ（0〜1） */
  fillOpacity?: number;
  height?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

export function AreaChart({
  title,
  labels,
  series,
  type = "default",
  gradient = true,
  curve = "smooth",
  fillOpacity = 0.3,
  height = 280,
  formatValue = defaultFormat,
  className = "",
}: AreaChartProps) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const colored = withColor(series);
  const shown = colored.filter((s) => !hidden.has(s.name));
  const stacks = stackSeries(
    shown.map((s) => s.values),
    type,
  );
  const extent = stacks.flat().flatMap((p) => (p ? p : []));
  const fmt =
    type === "percent" ? (v: number) => `${Math.round(v)}%` : formatValue;
  const smooth = curve === "smooth";
  return (
    <Frame
      kindLabel={
        type === "percent"
          ? "100% 積み上げ面グラフ"
          : type === "stacked"
            ? "積み上げ面グラフ"
            : "面グラフ"
      }
      title={title}
      labels={labels}
      series={colored}
      hidden={hidden}
      setHidden={setHidden}
      extent={type === "percent" ? [0, 100] : extent}
      height={height}
      formatValue={fmt}
      tooltipValue={
        type === "percent"
          ? (name, i) => {
              const k = shown.findIndex((s) => s.name === name);
              const p = stacks[k]?.[i];
              return p ? `${Math.round(p[1] - p[0])}%` : "—";
            }
          : undefined
      }
      className={className}
      defs={(gid) =>
        gradient &&
        shown.map((s, k) => (
          <linearGradient
            key={s.name}
            id={`${gid}-${k}`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop
              offset="0%"
              stopColor={s.color}
              stopOpacity={Math.min(1, fillOpacity * 2)}
            />
            <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
          </linearGradient>
        ))
      }
      plot={({ x, y, active, gid }) =>
        shown.map((s, k) => {
          // 欠損で区切った区間ごとに、上端の線と下端を逆にたどった面を作る
          const segs: number[][] = [];
          let cur: number[] = [];
          stacks[k].forEach((p, i) => {
            if (p === null) {
              if (cur.length) segs.push(cur);
              cur = [];
            } else cur.push(i);
          });
          if (cur.length) segs.push(cur);
          const fill = gradient ? `url(#${gid}-${k})` : s.color;
          return (
            <g key={s.name}>
              {segs.map((idx, j) => {
                const top = idx.map(
                  (i) =>
                    [x(i), y((stacks[k][i] as [number, number])[1])] as [
                      number,
                      number,
                    ],
                );
                const bottom = idx
                  .map(
                    (i) =>
                      [x(i), y((stacks[k][i] as [number, number])[0])] as [
                        number,
                        number,
                      ],
                  )
                  .reverse();
                return (
                  <g key={j}>
                    {idx.length > 1 && (
                      <path
                        d={`${smoothPath(top, smooth)}${smoothPath(bottom, smooth, false)}Z`}
                        fill={fill}
                        fillOpacity={gradient ? 1 : fillOpacity}
                      />
                    )}
                    {idx.length > 1 ? (
                      <path
                        d={smoothPath(top, smooth)}
                        fill="none"
                        stroke={s.color}
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    ) : (
                      <circle
                        cx={top[0][0]}
                        cy={top[0][1]}
                        r="2.5"
                        fill={s.color}
                      />
                    )}
                  </g>
                );
              })}
              {active !== null && stacks[k][active] && (
                <circle
                  cx={x(active)}
                  cy={y((stacks[k][active] as [number, number])[1])}
                  r="4"
                  fill="#fff"
                  stroke={s.color}
                  strokeWidth="2"
                />
              )}
            </g>
          );
        })
      }
    />
  );
}

export interface CompositeChartProps {
  title: string;
  labels: string[];
  series: CompositeSeries[];
  curve?: "linear" | "smooth";
  height?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

export function CompositeChart({
  title,
  labels,
  series,
  curve = "linear",
  height = 280,
  formatValue = defaultFormat,
  className = "",
}: CompositeChartProps) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const colored = withColor(series);
  const shown = colored.filter((s) => !hidden.has(s.name));
  const extent = shown.flatMap((s) =>
    s.values.filter((v): v is number => v !== null),
  );
  const bars = shown.filter((s) => s.type === "bar");
  const smooth = curve === "smooth";
  const order = { area: 1, line: 2, bar: 0 } as const;
  return (
    <Frame
      kindLabel="複合グラフ（棒・線・面）"
      title={title}
      labels={labels}
      series={colored}
      hidden={hidden}
      setHidden={setHidden}
      extent={extent}
      height={height}
      formatValue={formatValue}
      className={className}
      plot={({ x, y, band, baseY, active }) =>
        [...shown]
          .sort((a, b) => order[a.type] - order[b.type])
          .map((s) => {
            if (s.type === "bar") {
              const k = bars.indexOf(s);
              const w = (band * 0.7) / Math.max(1, bars.length);
              return (
                <g key={s.name}>
                  {s.values.map((v, i) => {
                    if (v === null || v === undefined) return null;
                    const top = Math.min(y(v), baseY);
                    return (
                      <rect
                        key={i}
                        x={x(i) - band * 0.35 + w * k}
                        y={top}
                        width={Math.max(1, w - 2)}
                        height={Math.abs(baseY - y(v))}
                        rx="2"
                        fill={s.color}
                        opacity={active === null || active === i ? 0.9 : 0.6}
                      />
                    );
                  })}
                </g>
              );
            }
            const pts = s.values.map((v, i) =>
              v === null || v === undefined
                ? null
                : ([x(i), y(v)] as [number, number]),
            );
            const segs: [number, number][][] = [];
            let cur: [number, number][] = [];
            pts.forEach((p) => {
              if (p) cur.push(p);
              else {
                if (cur.length) segs.push(cur);
                cur = [];
              }
            });
            if (cur.length) segs.push(cur);
            return (
              <g key={s.name}>
                {s.type === "area" &&
                  segs.map(
                    (sg, j) =>
                      sg.length > 1 && (
                        <path
                          key={`a${j}`}
                          d={`${smoothPath(sg, smooth)}L${sg[sg.length - 1][0]} ${baseY}L${sg[0][0]} ${baseY}Z`}
                          fill={s.color}
                          fillOpacity="0.18"
                        />
                      ),
                  )}
                {segs.map((sg, j) =>
                  sg.length > 1 ? (
                    <path
                      key={j}
                      d={smoothPath(sg, smooth)}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                  ) : (
                    <circle
                      key={j}
                      cx={sg[0][0]}
                      cy={sg[0][1]}
                      r="2.5"
                      fill={s.color}
                    />
                  ),
                )}
                {s.type === "line" &&
                  pts.map(
                    (p, i) =>
                      p && (
                        <circle
                          key={`p${i}`}
                          cx={p[0]}
                          cy={p[1]}
                          r={active === i ? 4 : 2.5}
                          fill="#fff"
                          stroke={s.color}
                          strokeWidth="2"
                        />
                      ),
                  )}
              </g>
            );
          })
      }
    />
  );
}
