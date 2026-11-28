/**
 * MatrixChart — 行 × 列の値を色の濃さで並べる行列（ヒートマップ。曜日 × 時間帯の件数、相関表など）
 *
 * 設計参考: Mantine MatrixChart, Mantine Heatmap, Nivo HeatMap
 * - 値の最小〜最大を colors（2 色以上）の間で補間して塗る（colorScale は純粋関数で export）。null は斜線の灰色
 * - 文字の色は背景の明るさから白・黒を選ぶ（textColorOn）。showValues で升目に値を書く
 * - 升目にホバー、またはグラフにフォーカスして ←→↑↓ で升目を選ぶと「行 × 列: 値」を出す
 * - 下に色の凡例（グラデーションの帯と最小・最大）。読み上げ用の表（sr-only）を必ず出す
 */

import { KeyboardEvent, useId, useState } from "react";

const defaultFormat = (v: number) => v.toLocaleString("ja-JP");

const hex = (c: string): [number, number, number] => {
  const h = c.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((x) => x + x)
          .join("")
      : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb: number[]) =>
  `#${rgb
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** t（0〜1）の位置の色。stops を等間隔に置いて線形補間 */
export function colorScale(stops: string[], t: number): string {
  if (stops.length === 0) return "#000000";
  if (stops.length === 1) return toHex(hex(stops[0]));
  const x =
    Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = hex(stops[i]);
  const b = hex(stops[i + 1]);
  return toHex(a.map((v, k) => v + (b[k] - v) * f));
}

/** 背景色の上で読みやすい文字色（相対輝度で白か濃紺） */
export function textColorOn(bg: string): string {
  const [r, g, b] = hex(bg).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#0f172a" : "#ffffff";
}

/** null を除いた最小・最大 */
export function matrixDomain(values: (number | null)[][]): [number, number] {
  const flat = values
    .flat()
    .filter((v): v is number => v !== null && Number.isFinite(v));
  if (!flat.length) return [0, 1];
  return [Math.min(...flat), Math.max(...flat)];
}

export interface MatrixChartProps {
  title: string;
  rows: string[];
  cols: string[];
  /** values[行][列] */
  values: (number | null)[][];
  /** 低い値 → 高い値の色（2 色以上） */
  colors?: string[];
  /** 色の範囲（省略でデータの最小・最大） */
  domain?: [number, number];
  showValues?: boolean;
  cellSize?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

export function MatrixChart({
  title,
  rows,
  cols,
  values,
  colors = ["#eff6ff", "#0072B2"],
  domain,
  showValues = false,
  cellSize = 36,
  formatValue = defaultFormat,
  className = "",
}: MatrixChartProps) {
  const gid = `mx${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [active, setActive] = useState<[number, number] | null>(null);
  const [lo, hi] = domain ?? matrixDomain(values);
  const left = 8 + Math.max(...rows.map((r) => r.length), 2) * 12;
  const top = 24;
  const w = left + cols.length * cellSize + 4;
  const h = top + rows.length * cellSize + 4;
  const t = (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);

  function onKeyDown(e: KeyboardEvent) {
    if (!rows.length || !cols.length) return;
    const [r, c] = active ?? [0, -1];
    const move: Record<string, [number, number]> = {
      ArrowRight: [0, 1],
      ArrowLeft: [0, -1],
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
    };
    if (move[e.key]) {
      const [dr, dc] = move[e.key];
      setActive([
        Math.min(rows.length - 1, Math.max(0, (active ? r : 0) + dr)),
        Math.min(cols.length - 1, Math.max(0, c + dc)),
      ]);
    } else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  const av = active ? values[active[0]]?.[active[1]] : undefined;
  return (
    <figure className={["inline-block max-w-full", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width={w}
        height={h}
        role="img"
        aria-label={`${title}（${rows.length} 行 × ${cols.length} 列の行列。矢印キーで升目ごとの値を確認できます）`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        className="block max-w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <defs>
          <pattern
            id={`${gid}-na`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="#f1f5f9" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke="#cbd5e1"
              strokeWidth="2"
            />
          </pattern>
        </defs>
        {cols.map((c, j) => (
          <text
            key={`c${j}`}
            x={left + j * cellSize + cellSize / 2}
            y={top - 8}
            textAnchor="middle"
            fontSize="11"
            fill={active?.[1] === j ? "#0f172a" : "#64748b"}
          >
            {c}
          </text>
        ))}
        {rows.map((r, i) => (
          <g key={`r${i}`}>
            <text
              x={left - 8}
              y={top + i * cellSize + cellSize / 2}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize="11"
              fill={active?.[0] === i ? "#0f172a" : "#64748b"}
            >
              {r}
            </text>
            {cols.map((_, j) => {
              const v = values[i]?.[j] ?? null;
              const fill =
                v === null ? `url(#${gid}-na)` : colorScale(colors, t(v));
              const on = active?.[0] === i && active[1] === j;
              return (
                <g
                  key={j}
                  onPointerEnter={() => setActive([i, j])}
                  onPointerLeave={() => setActive(null)}
                >
                  <rect
                    x={left + j * cellSize + 1}
                    y={top + i * cellSize + 1}
                    width={cellSize - 2}
                    height={cellSize - 2}
                    rx="3"
                    fill={fill}
                    stroke={on ? "#0f172a" : "none"}
                    strokeWidth="2"
                  />
                  {showValues && v !== null && (
                    <text
                      x={left + j * cellSize + cellSize / 2}
                      y={top + i * cellSize + cellSize / 2}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize="10"
                      fill={textColorOn(colorScale(colors, t(v)))}
                    >
                      {formatValue(v)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <p role="status" className="mt-1 min-h-5 text-xs text-slate-700">
        {active
          ? `${rows[active[0]]} × ${cols[active[1]]}: ${av === null || av === undefined ? "データなし" : formatValue(av)}`
          : ""}
      </p>
      <div
        aria-hidden
        className="mt-1 flex items-center gap-2 text-[10px] text-slate-500"
      >
        <span className="tabular-nums">{formatValue(lo)}</span>
        <span
          className="h-2 w-32 rounded"
          style={{
            background: `linear-gradient(to right, ${colors.join(", ")})`,
          }}
        />
        <span className="tabular-nums">{formatValue(hi)}</span>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <td />
            {cols.map((c, j) => (
              <th key={j} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <th scope="row">{r}</th>
              {cols.map((_, j) => {
                const v = values[i]?.[j] ?? null;
                return <td key={j}>{v === null ? "—" : formatValue(v)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
