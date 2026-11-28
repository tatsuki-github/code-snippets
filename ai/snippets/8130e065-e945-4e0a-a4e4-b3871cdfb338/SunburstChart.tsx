/**
 * SunburstChart — 階層データを同心のドーナツで描くサンバースト図と、割合を扇形で描く円グラフ PieChart（ライブラリ不要）
 *
 * 設計参考: Mantine SunburstChart, Mantine PieChart, Recharts PieChart
 * - Sunburst: 内側のリングが上位階層。子の角度は親の角度を値で按分（sunburstArcs は純粋関数で export）
 * - 色は最上位の項目ごとに決め、深い階層ほど薄くする。扇形にホバー・←→ で選ぶと中央に「親 / 子」と値・割合を出す
 * - PieChart: 12 時の位置から時計回り（pieAngles）。十分大きい扇形には割合を書き、凡例にも値と割合を出す
 * - どちらも role="img" と aria-label、読み上げ用の表（sr-only）付き
 */

import { KeyboardEvent, useState } from "react";

export interface SunburstNode {
  label: string;
  /** 葉の値。子を持つ場合は省略で子の合計 */
  value?: number;
  color?: string;
  children?: SunburstNode[];
}

export interface SunburstArc {
  /** 最上位からのラベルの並び */
  path: string[];
  depth: number;
  /** ラジアン（12 時から時計回り） */
  start: number;
  end: number;
  value: number;
  /** 最上位の項目の番号（色分け用） */
  root: number;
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
const pct = (r: number) =>
  `${(Math.round(r * 1000) / 10).toLocaleString("ja-JP")}%`;

/** ノードの値（value があればそれ、無ければ子の合計） */
export function nodeValue(n: SunburstNode): number {
  if (n.value !== undefined) return Math.max(0, n.value);
  return (n.children ?? []).reduce((a, c) => a + nodeValue(c), 0);
}

/** 階層を扇形の並びに（深さ優先・親が先） */
export function sunburstArcs(data: SunburstNode[]): SunburstArc[] {
  const total = data.reduce((a, n) => a + nodeValue(n), 0);
  const out: SunburstArc[] = [];
  const walk = (
    nodes: SunburstNode[],
    start: number,
    span: number,
    parentValue: number,
    depth: number,
    path: string[],
    root: number | null,
    inherited?: string,
  ) => {
    let acc = start;
    nodes.forEach((n, i) => {
      const v = nodeValue(n);
      const sweep = parentValue > 0 ? (v / parentValue) * span : 0;
      const r = root ?? i;
      const color = n.color ?? inherited;
      if (sweep > 0)
        out.push({
          path: [...path, n.label],
          depth,
          start: acc,
          end: acc + sweep,
          value: v,
          root: r,
          color,
        });
      if (n.children?.length)
        walk(
          n.children,
          acc,
          sweep,
          v,
          depth + 1,
          [...path, n.label],
          r,
          color,
        );
      acc += sweep;
    });
  };
  walk(data, 0, Math.PI * 2, total, 0, [], null);
  return out;
}

/** a が b の先頭部分（祖先または自分）か */
const isPrefix = (a: string[], b: string[]) =>
  a.length <= b.length && a.every((p, k) => b[k] === p);

/** 輪の一部（扇形の帯）の d 属性 */
function sector(c: number, r0: number, r1: number, a0: number, a1: number) {
  const e = Math.min(a1, a0 + Math.PI * 2 - 1e-4);
  const large = e - a0 > Math.PI ? 1 : 0;
  const p = (a: number, r: number) =>
    `${Math.round((c + r * Math.sin(a)) * 100) / 100} ${Math.round((c - r * Math.cos(a)) * 100) / 100}`;
  if (r0 <= 0)
    return `M${c} ${c}L${p(a0, r1)}A${r1} ${r1} 0 ${large} 1 ${p(e, r1)}Z`;
  return `M${p(a0, r1)}A${r1} ${r1} 0 ${large} 1 ${p(e, r1)}L${p(e, r0)}A${r0} ${r0} 0 ${large} 0 ${p(a0, r0)}Z`;
}

export interface SunburstChartProps {
  title: string;
  data: SunburstNode[];
  size?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

export function SunburstChart({
  title,
  data,
  size = 300,
  formatValue = defaultFormat,
  className = "",
}: SunburstChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const arcs = sunburstArcs(data);
  const depth = Math.max(1, ...arcs.map((a) => a.depth + 1));
  const c = size / 2;
  const hole = size * 0.16;
  const ring = (c - 2 - hole) / depth;
  const total = data.reduce((a, n) => a + nodeValue(n), 0);
  const focus = active !== null ? arcs[active] : null;

  function onKeyDown(e: KeyboardEvent) {
    const n = arcs.length;
    if (!n) return;
    if (e.key === "ArrowRight") setActive((a) => ((a ?? -1) + 1) % n);
    else if (e.key === "ArrowLeft") setActive((a) => ((a ?? 0) - 1 + n) % n);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  return (
    <figure
      className={["inline-flex flex-col items-center gap-2", className].join(
        " ",
      )}
    >
      <figcaption className="text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        role="img"
        aria-label={`${title}（サンバースト図。←→ で項目ごとの値を確認できます）`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        className="block max-w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {arcs.map((a, i) => {
          const lit =
            !focus ||
            isPrefix(a.path, focus.path) ||
            isPrefix(focus.path, a.path);
          return (
            <path
              key={i}
              d={sector(
                c,
                hole + a.depth * ring,
                hole + (a.depth + 1) * ring - 1,
                a.start,
                a.end,
              )}
              fill={a.color ?? PALETTE[a.root % PALETTE.length]}
              fillOpacity={(lit ? 1 : 0.3) * Math.max(0.35, 1 - a.depth * 0.22)}
              stroke="#fff"
              strokeWidth="1"
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
            />
          );
        })}
        <text x={c} y={c - 4} textAnchor="middle" fontSize="11" fill="#64748b">
          {focus ? focus.path[focus.path.length - 1] : "合計"}
        </text>
        <text
          x={c}
          y={c + 14}
          textAnchor="middle"
          fontSize="13"
          fontWeight="600"
          fill="#0f172a"
        >
          {focus ? formatValue(focus.value) : formatValue(total)}
        </text>
      </svg>
      <p role="status" className="min-h-5 text-xs text-slate-600">
        {focus
          ? `${focus.path.join(" / ")}: ${formatValue(focus.value)}（全体の ${pct(total > 0 ? focus.value / total : 0)}）`
          : ""}
      </p>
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
          {arcs.map((a, i) => (
            <tr key={i}>
              <th scope="row">{a.path.join(" / ")}</th>
              <td>{formatValue(a.value)}</td>
              <td>{pct(total > 0 ? a.value / total : 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** 各扇形の開始・終了角（ラジアン、12 時から時計回り）と割合。負の値は 0 とみなす */
export function pieAngles(
  values: number[],
): { start: number; end: number; ratio: number }[] {
  const total = values.reduce((a, v) => a + Math.max(0, v), 0);
  let acc = 0;
  return values.map((v) => {
    const ratio = total > 0 ? Math.max(0, v) / total : 0;
    const start = acc * Math.PI * 2;
    acc += ratio;
    return { start, end: acc * Math.PI * 2, ratio };
  });
}

export interface PieChartProps {
  title: string;
  slices: { label: string; value: number; color?: string }[];
  size?: number;
  /** 扇形の中に割合を書く */
  withLabels?: boolean;
  formatValue?: (v: number) => string;
  className?: string;
}

export function PieChart({
  title,
  slices,
  size = 220,
  withLabels = true,
  formatValue = defaultFormat,
  className = "",
}: PieChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const angles = pieAngles(slices.map((s) => s.value));
  const c = size / 2;
  const r = c - 4;
  const colorOf = (i: number) => slices[i].color ?? PALETTE[i % PALETTE.length];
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
        aria-label={`${title}（円グラフ）: ${slices.map((s, i) => `${s.label} ${pct(angles[i].ratio)}`).join("、")}`}
        className="block max-w-full"
      >
        {angles.map((a, i) => {
          if (a.ratio <= 0) return null;
          const mid = (a.start + a.end) / 2;
          const lr = r * (active === i ? 0.66 : 0.62);
          const dx = active === i ? 6 * Math.sin(mid) : 0;
          const dy = active === i ? -6 * Math.cos(mid) : 0;
          return (
            <g
              key={slices[i].label}
              transform={`translate(${dx} ${dy})`}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
            >
              <path
                d={sector(c, 0, r, a.start, a.end)}
                fill={colorOf(i)}
                stroke="#fff"
                strokeWidth="1.5"
                opacity={active === null || active === i ? 1 : 0.5}
              />
              {withLabels && a.ratio >= 0.06 && (
                <text
                  x={c + lr * Math.sin(mid)}
                  y={c - lr * Math.cos(mid)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#fff"
                  stroke="#0f172a"
                  strokeOpacity="0.3"
                  strokeWidth="2"
                  paintOrder="stroke"
                >
                  {pct(a.ratio)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <ul className="space-y-1 text-xs">
        {slices.map((s, i) => (
          <li key={s.label}>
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
              {s.label}
              <span className="tabular-nums text-slate-500">
                {formatValue(s.value)}（{pct(angles[i].ratio)}）
              </span>
            </button>
          </li>
        ))}
      </ul>
    </figure>
  );
}
