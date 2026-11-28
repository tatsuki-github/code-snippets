/**
 * RadarChart — 複数の指標を放射状の軸に取り、系列ごとの多角形で比べるレーダーチャート（ライブラリ不要）
 *
 * 設計参考: Mantine RadarChart, Recharts RadarChart
 * - 軸は 12 時の位置から時計回りに等間隔。目盛りは同心の多角形（levels 段）と、その値のラベル
 * - 複数系列を半透明の面＋線で重ねる。凡例ボタンで系列を隠す・戻す（aria-pressed）
 * - 頂点にホバー・フォーカスすると「軸名: 値」を出す。←→ で軸を順に選べる
 * - 座標計算（radarPoint / radarPolygon）は純粋関数で export。読み上げ用の表（sr-only）を必ず出す
 */

import { KeyboardEvent, useId, useState } from "react";

export interface RadarSeries {
  name: string;
  values: number[];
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

/** index 番目の軸（count 本中）上で、中心から ratio（0〜1）の位置の座標。12 時から時計回り */
export function radarPoint(
  index: number,
  count: number,
  ratio: number,
  radius: number,
  cx: number,
  cy: number,
): [number, number] {
  const a = (Math.PI * 2 * index) / Math.max(1, count);
  return [cx + radius * ratio * Math.sin(a), cy - radius * ratio * Math.cos(a)];
}

/** 値の並びを SVG の points 文字列に（max で正規化し 0〜1 に切り詰める） */
export function radarPolygon(
  values: number[],
  max: number,
  radius: number,
  cx: number,
  cy: number,
): string {
  return values
    .map((v, i) => {
      const ratio = max > 0 ? Math.min(1, Math.max(0, v / max)) : 0;
      const [x, y] = radarPoint(i, values.length, ratio, radius, cx, cy);
      return `${round(x)},${round(y)}`;
    })
    .join(" ");
}

const round = (n: number) => Math.round(n * 100) / 100;

export interface RadarChartProps {
  title: string;
  axes: string[];
  series: RadarSeries[];
  /** 外周の値（既定はデータの最大値を切りのよい数に切り上げ） */
  max?: number;
  /** 目盛り多角形の段数 */
  levels?: number;
  size?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= v) ?? 10 * mag;
}

export function RadarChart({
  title,
  axes,
  series,
  max,
  levels = 4,
  size = 320,
  formatValue = defaultFormat,
  className = "",
}: RadarChartProps) {
  const id = useId();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [active, setActive] = useState<number | null>(null);
  const colored = series.map((s, i) => ({
    ...s,
    color: s.color ?? PALETTE[i % PALETTE.length],
  }));
  const shown = colored.filter((s) => !hidden.has(s.name));
  const top = max ?? niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const n = axes.length;
  const c = size / 2;
  const r = size / 2 - 48;

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowRight") setActive((a) => ((a ?? -1) + 1) % n);
    else if (e.key === "ArrowLeft") setActive((a) => ((a ?? 0) - 1 + n) % n);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  return (
    <figure className={["inline-block", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          role="img"
          aria-label={`${title}（レーダーチャート。←→ で軸ごとの値を確認できます）`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          className="block max-w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {Array.from({ length: levels }, (_, k) => {
            const ratio = (k + 1) / levels;
            const pts = axes
              .map((_, i) =>
                radarPoint(i, n, ratio, r, c, c).map(round).join(","),
              )
              .join(" ");
            return (
              <g key={k}>
                <polygon points={pts} fill="none" stroke="#e2e8f0" />
                <text
                  x={c + 3}
                  y={c - r * ratio}
                  fontSize="10"
                  fill="#94a3b8"
                  dominantBaseline="middle"
                >
                  {formatValue(
                    Number(((top * (k + 1)) / levels).toPrecision(6)),
                  )}
                </text>
              </g>
            );
          })}
          {axes.map((label, i) => {
            const [x, y] = radarPoint(i, n, 1, r, c, c);
            const [lx, ly] = radarPoint(i, n, 1, r + 16, c, c);
            const anchor =
              Math.abs(lx - c) < 4 ? "middle" : lx > c ? "start" : "end";
            return (
              <g key={label}>
                <line
                  x1={c}
                  y1={c}
                  x2={x}
                  y2={y}
                  stroke={active === i ? "#64748b" : "#e2e8f0"}
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor={anchor}
                  dominantBaseline="middle"
                  fontSize="11"
                  fill={active === i ? "#0f172a" : "#475569"}
                  fontWeight={active === i ? 600 : 400}
                >
                  {label}
                </text>
              </g>
            );
          })}
          {shown.map((s) => (
            <g key={s.name}>
              <polygon
                points={radarPolygon(s.values, top, r, c, c)}
                fill={s.color}
                fillOpacity="0.18"
                stroke={s.color}
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {s.values.map((v, i) => {
                const [x, y] = radarPoint(
                  i,
                  n,
                  top > 0 ? Math.min(1, Math.max(0, v / top)) : 0,
                  r,
                  c,
                  c,
                );
                return (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={active === i ? 4.5 : 3}
                    fill="#fff"
                    stroke={s.color}
                    strokeWidth="2"
                    onPointerEnter={() => setActive(i)}
                    onPointerLeave={() => setActive(null)}
                  />
                );
              })}
            </g>
          ))}
        </svg>
        {active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute left-2 top-2 z-10 min-w-28 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          >
            <p className="mb-1 font-semibold text-slate-900">{axes[active]}</p>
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
                  {s.values[active] === undefined
                    ? "—"
                    : formatValue(s.values[active])}
                </span>
              </p>
            ))}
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
      <table className="sr-only" id={`${id}-t`}>
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">軸</th>
            {colored.map((s) => (
              <th key={s.name} scope="col">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {axes.map((a, i) => (
            <tr key={a}>
              <th scope="row">{a}</th>
              {colored.map((s) => (
                <td key={s.name}>
                  {s.values[i] === undefined ? "—" : formatValue(s.values[i])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
