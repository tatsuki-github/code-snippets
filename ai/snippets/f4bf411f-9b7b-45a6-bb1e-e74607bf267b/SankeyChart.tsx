/**
 * SankeyChart — ノード間の流量を太さで表すサンキー図（流入元 → 中間 → 行き先の内訳。ライブラリ不要）
 *
 * 設計参考: Mantine SankeyChart, d3-sankey
 * - 列はリンクをたどった最長の深さで決め、行き先のない末端は右端の列にそろえる（sankeyLayout は純粋関数で export）
 * - ノードの高さは流入・流出の大きい方に比例。全列で同じ縮尺にし、列ごとに縦中央へ寄せる
 * - リンクは出発側・到着側ともに相手ノードの上下順に積むので、交差が少ない。太さ = 流量
 * - リンクやノードにホバー、またはグラフにフォーカスして ←→ でリンクを選ぶと「A → B: 値」を出す。読み上げ用の表付き
 */

import { KeyboardEvent, useState } from "react";

export interface SankeyNode {
  id: string;
  label?: string;
  color?: string;
}

export interface SankeyLink {
  source: string;
  target: string;
  value: number;
}

export interface LaidNode {
  id: string;
  index: number;
  column: number;
  x: number;
  y: number;
  h: number;
  value: number;
}

export interface LaidLink {
  index: number;
  source: number;
  target: number;
  value: number;
  width: number;
  /** 出発側の上端 y */
  sy: number;
  /** 到着側の上端 y */
  ty: number;
}

export interface SankeyLayoutOptions {
  width: number;
  height: number;
  nodeWidth?: number;
  nodePadding?: number;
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

/** ノードの列・位置・高さと、リンクの太さ・両端の位置を求める（存在しない id のリンクと 0 以下の流量は無視） */
export function sankeyLayout(
  nodes: SankeyNode[],
  links: SankeyLink[],
  { width, height, nodeWidth = 14, nodePadding = 12 }: SankeyLayoutOptions,
): { nodes: LaidNode[]; links: LaidLink[]; columns: number } {
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const valid = links
    .map((l, index) => ({
      index,
      source: idx.get(l.source),
      target: idx.get(l.target),
      value: l.value,
    }))
    .filter(
      (
        l,
      ): l is {
        index: number;
        source: number;
        target: number;
        value: number;
      } =>
        l.source !== undefined &&
        l.target !== undefined &&
        l.source !== l.target &&
        l.value > 0,
    );
  const col = nodes.map(() => 0);
  // 最長経路の深さ（循環があっても nodes.length 回で打ち切る）
  for (let k = 0; k < nodes.length; k++) {
    let changed = false;
    for (const l of valid)
      if (
        col[l.target] < col[l.source] + 1 &&
        col[l.source] + 1 < nodes.length
      ) {
        col[l.target] = col[l.source] + 1;
        changed = true;
      }
    if (!changed) break;
  }
  const maxCol = Math.max(0, ...col);
  const hasOut = nodes.map((_, i) => valid.some((l) => l.source === i));
  const hasIn = nodes.map((_, i) => valid.some((l) => l.target === i));
  nodes.forEach((_, i) => {
    if (!hasOut[i] && hasIn[i]) col[i] = maxCol;
  });
  const value = nodes.map((_, i) => {
    const inn = valid
      .filter((l) => l.target === i)
      .reduce((a, l) => a + l.value, 0);
    const out = valid
      .filter((l) => l.source === i)
      .reduce((a, l) => a + l.value, 0);
    return Math.max(inn, out);
  });
  const columns = Array.from({ length: maxCol + 1 }, (_, c) =>
    nodes.map((_, i) => i).filter((i) => col[i] === c),
  );
  const ky = Math.min(
    ...columns
      .filter((ids) => ids.length)
      .map((ids) => {
        const sum = ids.reduce((a, i) => a + value[i], 0);
        return sum > 0
          ? Math.max(0, height - (ids.length - 1) * nodePadding) / sum
          : Infinity;
      }),
  );
  const k = Number.isFinite(ky) ? ky : 0;
  const laid: LaidNode[] = nodes.map((n, i) => ({
    id: n.id,
    index: i,
    column: col[i],
    x: 0,
    y: 0,
    h: value[i] * k,
    value: value[i],
  }));
  columns.forEach((ids, c) => {
    const used =
      ids.reduce((a, i) => a + laid[i].h, 0) +
      Math.max(0, ids.length - 1) * nodePadding;
    let y = Math.max(0, (height - used) / 2);
    for (const i of ids) {
      laid[i].x = maxCol === 0 ? 0 : (c * (width - nodeWidth)) / maxCol;
      laid[i].y = y;
      y += laid[i].h + nodePadding;
    }
  });
  const out: LaidLink[] = valid.map((l) => ({
    ...l,
    width: l.value * k,
    sy: 0,
    ty: 0,
  }));
  laid.forEach((n) => {
    let sy = n.y;
    out
      .filter((l) => l.source === n.index)
      .sort((a, b) => laid[a.target].y - laid[b.target].y)
      .forEach((l) => {
        l.sy = sy;
        sy += l.width;
      });
    let ty = n.y;
    out
      .filter((l) => l.target === n.index)
      .sort((a, b) => laid[a.source].y - laid[b.source].y)
      .forEach((l) => {
        l.ty = ty;
        ty += l.width;
      });
  });
  return { nodes: laid, links: out, columns: maxCol + 1 };
}

export interface SankeyChartProps {
  title: string;
  nodes: SankeyNode[];
  links: SankeyLink[];
  height?: number;
  nodeWidth?: number;
  nodePadding?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

const W = 640;
const LABEL_SPACE = 96;

export function SankeyChart({
  title,
  nodes,
  links,
  height = 320,
  nodeWidth = 14,
  nodePadding = 14,
  formatValue = defaultFormat,
  className = "",
}: SankeyChartProps) {
  const [activeLink, setActiveLink] = useState<number | null>(null);
  const [activeNode, setActiveNode] = useState<number | null>(null);
  const layout = sankeyLayout(nodes, links, {
    width: W - LABEL_SPACE * 2,
    height: height - 8,
    nodeWidth,
    nodePadding,
  });
  const ox = LABEL_SPACE;
  const oy = 4;
  const colorOf = (i: number) => nodes[i]?.color ?? PALETTE[i % PALETTE.length];
  const nameOf = (i: number) => nodes[i]?.label ?? nodes[i]?.id ?? "";
  const lit = (l: LaidLink) =>
    activeLink !== null
      ? activeLink === l.index
      : activeNode !== null
        ? l.source === activeNode || l.target === activeNode
        : true;

  function onKeyDown(e: KeyboardEvent) {
    const n = layout.links.length;
    if (!n) return;
    const at =
      activeLink === null
        ? -1
        : layout.links.findIndex((l) => l.index === activeLink);
    if (e.key === "ArrowRight" || e.key === "ArrowDown")
      setActiveLink(layout.links[(at + 1) % n].index);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      setActiveLink(layout.links[(at - 1 + n) % n].index);
    else if (e.key === "Escape") setActiveLink(null);
    else return;
    setActiveNode(null);
    e.preventDefault();
  }

  const al =
    activeLink !== null
      ? layout.links.find((l) => l.index === activeLink)
      : undefined;
  const an = activeNode !== null ? layout.nodes[activeNode] : undefined;
  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          role="img"
          aria-label={`${title}（サンキー図。←→ で流れごとの値を確認できます）`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onBlur={() => setActiveLink(null)}
          className="block h-auto w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {layout.links.map((l) => {
            const s = layout.nodes[l.source];
            const t = layout.nodes[l.target];
            const x0 = ox + s.x + nodeWidth;
            const x1 = ox + t.x;
            const y0 = oy + l.sy + l.width / 2;
            const y1 = oy + l.ty + l.width / 2;
            const mx = (x0 + x1) / 2;
            return (
              <path
                key={l.index}
                d={`M${x0} ${y0}C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`}
                fill="none"
                stroke={colorOf(l.source)}
                strokeWidth={Math.max(1, l.width)}
                strokeOpacity={lit(l) ? 0.45 : 0.12}
                onPointerEnter={() => setActiveLink(l.index)}
                onPointerLeave={() => setActiveLink(null)}
              />
            );
          })}
          {layout.nodes.map((n) => {
            const last = n.column === layout.columns - 1 && layout.columns > 1;
            return (
              <g
                key={n.id}
                onPointerEnter={() => setActiveNode(n.index)}
                onPointerLeave={() => setActiveNode(null)}
              >
                <rect
                  x={ox + n.x}
                  y={oy + n.y}
                  width={nodeWidth}
                  height={Math.max(1, n.h)}
                  fill={colorOf(n.index)}
                  rx="2"
                />
                <text
                  x={last ? ox + n.x + nodeWidth + 6 : ox + n.x - 6}
                  y={oy + n.y + n.h / 2}
                  textAnchor={last ? "start" : "end"}
                  dominantBaseline="middle"
                  fontSize="11"
                  fill="#334155"
                >
                  {nameOf(n.index)}
                </text>
              </g>
            );
          })}
        </svg>
        {(al || an) && (
          <div
            role="status"
            className="pointer-events-none absolute left-1/2 top-1 z-10 -translate-x-1/2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-lg"
          >
            {al ? (
              <span className="text-slate-800">
                {nameOf(al.source)} → {nameOf(al.target)}:{" "}
                <span className="font-semibold tabular-nums">
                  {formatValue(al.value)}
                </span>
              </span>
            ) : an ? (
              <span className="text-slate-800">
                {nameOf(an.index)}:{" "}
                <span className="font-semibold tabular-nums">
                  {formatValue(an.value)}
                </span>
              </span>
            ) : null}
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">流入元</th>
            <th scope="col">行き先</th>
            <th scope="col">量</th>
          </tr>
        </thead>
        <tbody>
          {layout.links.map((l) => (
            <tr key={l.index}>
              <td>{nameOf(l.source)}</td>
              <td>{nameOf(l.target)}</td>
              <td>{formatValue(l.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
