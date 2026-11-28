/**
 * Treemap — 全体に占める大きさを長方形の面積で並べるツリーマップと、10×10 の升目で割合を示すワッフルチャート（ライブラリ不要）
 *
 * 設計参考: Mantine Treemap, Mantine WaffleChart, d3-hierarchy treemapSquarify
 * - Treemap: 縦横比が 1 に近くなるよう行ごとに詰める squarified 配置（squarify は純粋関数で export、入力順のまま矩形を返す）
 * - 矩形が十分大きいときだけ名前と値を中に書く。ホバー・←→ で項目を選ぶと値と割合をツールチップに出す
 * - WaffleChart: 端数は最大剰余法で配り、升目の合計がちょうど rows×cols になる（waffleCells）
 * - どちらも role="img" と aria-label、読み上げ用の表（sr-only）付き。色だけに頼らないよう凡例に割合を書く
 */

import { KeyboardEvent, useState } from "react";

export interface TreemapRect {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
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
const pct = (r: number) =>
  `${(Math.round(r * 1000) / 10).toLocaleString("ja-JP")}%`;

/** squarified treemap。返り値は values と同じ順（0 以下の値は幅 0 の矩形） */
export function squarify(
  values: number[],
  x: number,
  y: number,
  width: number,
  height: number,
): TreemapRect[] {
  const out: TreemapRect[] = values.map((_, index) => ({
    index,
    x,
    y,
    w: 0,
    h: 0,
  }));
  const total = values.reduce((a, v) => a + Math.max(0, v), 0);
  if (total <= 0 || width <= 0 || height <= 0) return out;
  const scale = (width * height) / total;
  const items = values
    .map((v, index) => ({ index, area: Math.max(0, v) * scale }))
    .filter((it) => it.area > 0)
    .sort((a, b) => b.area - a.area);
  let rx = x;
  let ry = y;
  let rw = width;
  let rh = height;
  const worst = (row: { area: number }[], side: number) => {
    const s = row.reduce((a, it) => a + it.area, 0);
    const max = Math.max(...row.map((it) => it.area));
    const min = Math.min(...row.map((it) => it.area));
    return Math.max(
      (side * side * max) / (s * s),
      (s * s) / (side * side * min),
    );
  };
  const layout = (row: { index: number; area: number }[]) => {
    const s = row.reduce((a, it) => a + it.area, 0);
    if (rw >= rh) {
      const colW = s / rh;
      let cy = ry;
      for (const it of row) {
        const h = it.area / colW;
        out[it.index] = { index: it.index, x: rx, y: cy, w: colW, h };
        cy += h;
      }
      rx += colW;
      rw -= colW;
    } else {
      const rowH = s / rw;
      let cx = rx;
      for (const it of row) {
        const w = it.area / rowH;
        out[it.index] = { index: it.index, x: cx, y: ry, w, h: rowH };
        cx += w;
      }
      ry += rowH;
      rh -= rowH;
    }
  };
  let row: { index: number; area: number }[] = [];
  for (const it of items) {
    const side = Math.min(rw, rh);
    if (row.length === 0 || worst([...row, it], side) <= worst(row, side))
      row.push(it);
    else {
      layout(row);
      row = [it];
    }
  }
  if (row.length) layout(row);
  return out;
}

export interface TreemapItem {
  label: string;
  value: number;
  color?: string;
}

export interface TreemapProps {
  title: string;
  data: TreemapItem[];
  height?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

const W = 600;

export function Treemap({
  title,
  data,
  height = 320,
  formatValue = defaultFormat,
  className = "",
}: TreemapProps) {
  const [active, setActive] = useState<number | null>(null);
  const rects = squarify(
    data.map((d) => d.value),
    0,
    0,
    W,
    height,
  );
  const total = data.reduce((a, d) => a + Math.max(0, d.value), 0);
  const order = rects
    .filter((r) => r.w > 0 && r.h > 0)
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((r) => r.index);

  function onKeyDown(e: KeyboardEvent) {
    if (!order.length) return;
    const at = active === null ? -1 : order.indexOf(active);
    if (e.key === "ArrowRight" || e.key === "ArrowDown")
      setActive(order[(at + 1) % order.length]);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      setActive(order[(at - 1 + order.length) % order.length]);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  const a = active !== null ? rects[active] : null;
  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          role="img"
          aria-label={`${title}（ツリーマップ。←→ で項目ごとの値を確認できます）`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          className="block h-auto w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {rects.map((r) => {
            if (r.w <= 0 || r.h <= 0) return null;
            const d = data[r.index];
            const color = d.color ?? PALETTE[r.index % PALETTE.length];
            const big = r.w > 64 && r.h > 34;
            return (
              <g
                key={r.index}
                onPointerEnter={() => setActive(r.index)}
                onPointerLeave={() => setActive(null)}
              >
                <rect
                  x={r.x + 1}
                  y={r.y + 1}
                  width={Math.max(0, r.w - 2)}
                  height={Math.max(0, r.h - 2)}
                  rx="3"
                  fill={color}
                  opacity={active === null || active === r.index ? 1 : 0.55}
                  stroke={active === r.index ? "#0f172a" : "none"}
                  strokeWidth="2"
                />
                {big && (
                  <>
                    <text
                      x={r.x + 8}
                      y={r.y + 18}
                      fontSize="12"
                      fontWeight="600"
                      fill="#fff"
                    >
                      {d.label}
                    </text>
                    <text
                      x={r.x + 8}
                      y={r.y + 33}
                      fontSize="11"
                      fill="#fff"
                      opacity="0.9"
                    >
                      {formatValue(d.value)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
        {a && active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{
              left: `${Math.min(70, ((a.x + a.w / 2) / W) * 100)}%`,
              top: `${Math.min(80, ((a.y + a.h / 2) / height) * 100)}%`,
            }}
          >
            <p className="font-semibold text-slate-900">{data[active].label}</p>
            <p className="tabular-nums text-slate-700">
              {formatValue(data[active].value)}（
              {pct(total > 0 ? Math.max(0, data[active].value) / total : 0)}）
            </p>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">項目</th>
            <th scope="col">値</th>
            <th scope="col">割合</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{formatValue(d.value)}</td>
              <td>{pct(total > 0 ? Math.max(0, d.value) / total : 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** 升目ごとの項目番号（最大剰余法で端数を配る）。合計が 0 なら全部 -1 */
export function waffleCells(values: number[], cells = 100): number[] {
  const total = values.reduce((a, v) => a + Math.max(0, v), 0);
  if (total <= 0) return Array(cells).fill(-1);
  const exact = values.map((v) => (Math.max(0, v) / total) * cells);
  const counts = exact.map(Math.floor);
  let rest = cells - counts.reduce((a, c) => a + c, 0);
  const byRemainder = exact
    .map((e, i) => ({ i, r: e - Math.floor(e) }))
    .sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; rest > 0 && k < byRemainder.length; k++, rest--)
    counts[byRemainder[k].i]++;
  return counts.flatMap((c, i) => Array<number>(c).fill(i));
}

export interface WaffleChartProps {
  title: string;
  data: TreemapItem[];
  rows?: number;
  cols?: number;
  /** 1 升の大きさ（px） */
  cellSize?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

export function WaffleChart({
  title,
  data,
  rows = 10,
  cols = 10,
  cellSize = 20,
  formatValue = defaultFormat,
  className = "",
}: WaffleChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const cells = waffleCells(
    data.map((d) => d.value),
    rows * cols,
  );
  const counts = data.map((_, i) => cells.filter((c) => c === i).length);
  const gap = 3;
  const w = cols * (cellSize + gap) - gap;
  const h = rows * (cellSize + gap) - gap;
  const colorOf = (i: number) => data[i]?.color ?? PALETTE[i % PALETTE.length];
  return (
    <figure
      className={[
        "inline-flex flex-col gap-3 sm:flex-row sm:items-center",
        className,
      ].join(" ")}
    >
      <figcaption className="sr-only">{title}</figcaption>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width={w}
        height={h}
        role="img"
        aria-label={`${title}（ワッフルチャート、1 升 = ${pct(1 / (rows * cols))}）: ${data.map((d, i) => `${d.label} ${counts[i]} 升`).join("、")}`}
        className="block max-w-full"
      >
        {cells.map((c, k) => (
          <rect
            key={k}
            x={(k % cols) * (cellSize + gap)}
            y={Math.floor(k / cols) * (cellSize + gap)}
            width={cellSize}
            height={cellSize}
            rx="3"
            fill={c < 0 ? "#e2e8f0" : colorOf(c)}
            opacity={active === null || active === c ? 1 : 0.25}
            onPointerEnter={() => c >= 0 && setActive(c)}
            onPointerLeave={() => setActive(null)}
          />
        ))}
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
                className="h-2.5 w-2.5 rounded-sm"
                style={{ background: colorOf(i) }}
              />
              {d.label}
              <span className="tabular-nums text-slate-500">
                {formatValue(d.value)}（{pct(counts[i] / (rows * cols))}）
              </span>
            </button>
          </li>
        ))}
      </ul>
    </figure>
  );
}
