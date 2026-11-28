/**
 * KnowledgeGraph — ナレッジグラフ（ノードと関係）の表示。力学モデルで自動配置し、ドラッグ・拡大縮小・全体表示ができる（ライブラリ不要）
 *
 * 設計参考: Neo4j Bloom, Sigma.js, Cytoscape.js, react-force-graph
 * - 配置は同梱の graphLayout.ts（seed 固定で毎回同じ）。layout を渡すとサーバー側などで計算済みの座標をそのまま使う
 * - 背景ドラッグでパン、ノードドラッグで移動、ホイールでカーソル位置を中心に拡大縮小。最初は全体が収まるように自動で合わせる
 * - 種類（type）ごとに色と形を変える（色覚の違いでも区別できるよう形も変える）。大きさは size か、つながりの数
 * - ホバー・選択したノードと隣接ノードだけを強調し、ほかは薄くする。highlightPath を渡すと経路を強調
 * - 同じ 2 ノード間の複数の関係・逆向きの関係は曲線で描き分ける。自己ループにも対応。関係名は hover / always / never
 * - 拡大率が小さいときはラベルを省略（強調中のものは常に表示）
 * - キーボード: ←→ でノードを順に移動、Enter で選択、Esc で解除、+ / − で拡大縮小、0 で全体表示
 * - 読み上げ用に関係の一覧（sr-only）を出す
 * - hiddenTypes で種類を隠しても、配置は全ノードで計算するので位置が飛ばない
 */

import { KeyboardEvent, PointerEvent as ReactPointerEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { centerOn, fitView, forceLayout, neighborsOf, pairKey, pathPairs, type Point, type View, zoomAt } from "./graphLayout";

export type NodeShape = "circle" | "square" | "diamond" | "hexagon" | "triangle";

export interface GraphNode {
  id: string;
  label: string;
  type?: string;
  /** 1〜5 程度。省略時はつながりの数で決める */
  size?: number;
}

export interface GraphEdge {
  id?: string;
  source: string;
  target: string;
  label?: string;
  weight?: number;
}

export interface NodeTypeStyle {
  color?: string;
  shape?: NodeShape;
  /** 凡例・ツールチップでの表示名 */
  label?: string;
}

export type ResolvedTypeStyle = Required<NodeTypeStyle>;

/** 色覚の違いで区別しやすい Okabe-Ito 系の色 */
export const GRAPH_PALETTE = ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#8C6D00", "#555555"];
const SHAPES: NodeShape[] = ["circle", "square", "diamond", "hexagon", "triangle"];

/** ノードに出てくる種類ごとの色・形・表示名（指定がなければ出現順に割り当てる） */
export function resolveTypeStyles(nodes: GraphNode[], types: Record<string, NodeTypeStyle> = {}): Record<string, ResolvedTypeStyle> {
  const out: Record<string, ResolvedTypeStyle> = {};
  let i = 0;
  for (const node of nodes) {
    const type = node.type ?? "";
    if (type in out) continue;
    const given = types[type] ?? {};
    out[type] = { color: given.color ?? GRAPH_PALETTE[i % GRAPH_PALETTE.length], shape: given.shape ?? SHAPES[i % SHAPES.length], label: given.label ?? (type || "その他") };
    i++;
  }
  return out;
}

/** 原点を中心とした半径 r の図形の path */
export function shapePath(shape: NodeShape, r: number): string {
  const f = (v: number) => Number(v.toFixed(2));
  if (shape === "square") {
    const s = f(r * 0.88);
    return `M${-s},${-s}H${s}V${s}H${-s}Z`;
  }
  if (shape === "diamond") {
    const d = f(r * 1.2);
    return `M0,${-d}L${d},0L0,${d}L${-d},0Z`;
  }
  if (shape === "hexagon" || shape === "triangle") {
    const sides = shape === "hexagon" ? 6 : 3;
    const R = shape === "hexagon" ? r * 1.05 : r * 1.3;
    const pts = Array.from({ length: sides }, (_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
      return `${f(R * Math.cos(a))},${f(R * Math.sin(a) + (shape === "triangle" ? r * 0.2 : 0))}`;
    });
    return `M${pts.join("L")}Z`;
  }
  return `M${-r},0a${r},${r} 0 1,0 ${r * 2},0a${r},${r} 0 1,0 ${-r * 2},0`;
}

/** ノードの半径（size 指定、なければつながりの数から） */
export function nodeRadius(size: number | undefined, degree: number): number {
  if (size !== undefined && Number.isFinite(size)) return 6 + Math.max(0, Math.min(8, size)) * 2.5;
  return 7 + Math.min(9, Math.sqrt(degree) * 3);
}

/** 関係の線。offset が 0 なら直線、それ以外は曲線。端はノードの外周で止める */
export function edgeGeometry(a: Point, b: Point, offset: number, ra: number, rb: number): { d: string; label: Point; end: Point; dir: Point } {
  const f = (v: number) => Number(v.toFixed(2));
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const c = { x: (a.x + b.x) / 2 + nx * offset * 2, y: (a.y + b.y) / 2 + ny * offset * 2 };
  const toward = (p: Point, q: Point, dist: number) => {
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { x: p.x + ((q.x - p.x) / l) * dist, y: p.y + ((q.y - p.y) / l) * dist };
  };
  const via = offset === 0 ? b : c;
  const start = toward(a, via, ra);
  const end = toward(b, offset === 0 ? a : c, rb + 2);
  const back = offset === 0 ? start : c;
  const dl = Math.hypot(end.x - back.x, end.y - back.y) || 1;
  const dir = { x: (end.x - back.x) / dl, y: (end.y - back.y) / dl };
  const d = offset === 0 ? `M${f(start.x)},${f(start.y)}L${f(end.x)},${f(end.y)}` : `M${f(start.x)},${f(start.y)}Q${f(c.x)},${f(c.y)} ${f(end.x)},${f(end.y)}`;
  const label = offset === 0 ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0.25 * a.x + 0.5 * c.x + 0.25 * b.x, y: 0.25 * a.y + 0.5 * c.y + 0.25 * b.y };
  return { d, label, end, dir };
}

/** 同じ 2 ノード間の関係ごとの曲げ量（向きによらず重ならない） */
export function edgeOffsets(edges: GraphEdge[], gap = 16): number[] {
  const groups = new Map<string, number[]>();
  edges.forEach((e, i) => {
    if (e.source === e.target) return;
    const key = pairKey(e.source, e.target);
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  const out = edges.map(() => 0);
  for (const list of groups.values()) {
    list.forEach((edgeIndex, k) => {
      const e = edges[edgeIndex];
      const sign = e.source < e.target ? 1 : -1; // 基準の向き（id の小さい方→大きい方）に対する左右
      out[edgeIndex] = (k - (list.length - 1) / 2) * gap * sign;
    });
  }
  return out;
}

function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => el.clientWidth > 0 && setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

const truncate = (s: string, n: number) => (Array.from(s).length > n ? `${Array.from(s).slice(0, n - 1).join("")}…` : s);

export interface KnowledgeGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** グラフの名前（読み上げ・見出し用） */
  title: string;
  types?: Record<string, NodeTypeStyle>;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** 隠す種類（凡例の切り替えと組み合わせる） */
  hiddenTypes?: string[];
  /** 強調する経路（ノード id の並び。shortestPath の結果など） */
  highlightPath?: string[] | null;
  /** 渡すたびにそのノードへ寄せる。同じノードへ再度寄せるときも新しいオブジェクトを渡す */
  focus?: { id: string } | null;
  /** 計算済みの座標。渡したノードは力学配置をしない */
  layout?: Record<string, Point>;
  /** 向きの矢印を描く（既定 true） */
  directed?: boolean;
  edgeLabels?: "hover" | "always" | "never";
  linkDistance?: number;
  height?: number;
  className?: string;
}

interface Drag {
  mode: "pan" | "node";
  id?: string;
  sx: number;
  sy: number;
  origin: View | Point;
  moved: boolean;
}

export function KnowledgeGraph({
  nodes,
  edges,
  title,
  types,
  selectedId = null,
  onSelect,
  hiddenTypes = [],
  highlightPath = null,
  focus = null,
  layout,
  directed = true,
  edgeLabels = "hover",
  linkDistance = 90,
  height = 440,
  className = "",
}: KnowledgeGraphProps) {
  const uid = useId();
  const { ref, width } = useWidth(640);
  const svgRef = useRef<SVGSVGElement>(null);
  const [seed, setSeed] = useState(1);
  const [view, setView] = useState<View | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);

  const styles = useMemo(() => resolveTypeStyles(nodes, types), [nodes, types]);
  const layoutKey = `${nodes.map((n) => n.id).join("\u0000")}\u0001${edges.map((e) => `${e.source}\u0000${e.target}`).join("\u0000")}\u0001${seed}`;
  const base = useMemo(
    () => {
      const free = nodes.filter((n) => !layout?.[n.id]);
      const computed = free.length ? forceLayout(nodes.map((n) => ({ id: n.id, fixed: layout?.[n.id] })), edges, { seed, linkDistance }) : {};
      return { ...computed, ...(layout ?? {}) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 内容が同じなら配置し直さない
    [layoutKey, layout, linkDistance]
  );
  const [moved, setMoved] = useState<{ key: string; pos: Record<string, Point> }>({ key: "", pos: {} });
  const movedPos = moved.key === layoutKey ? moved.pos : {};
  const pos = (id: string): Point => movedPos[id] ?? base[id] ?? { x: 0, y: 0 };

  const hidden = new Set(hiddenTypes);
  const visibleNodes = nodes.filter((n) => !hidden.has(n.type ?? ""));
  const visibleIds = new Set(visibleNodes.map((n) => n.id));
  const visibleEdges = edges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const degree = new Map<string, number>();
  for (const e of visibleEdges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    if (e.target !== e.source) degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  const radius = (n: GraphNode) => nodeRadius(n.size, degree.get(n.id) ?? 0);

  const fitted = fitView(visibleNodes.map((n) => pos(n.id)), width, height, 56, 1.6);
  const v = view ?? fitted;
  const viewRef = useRef(v);
  viewRef.current = v;

  // ホイールの拡大縮小（React の onWheel は passive で preventDefault できないため直接登録）
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
      setView(zoomAt(viewRef.current, factor, e.clientX - rect.left, e.clientY - rect.top));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  const posRef = useRef(pos);
  posRef.current = pos;
  useEffect(() => {
    if (!focus || !byId.has(focus.id)) return;
    const cur = viewRef.current;
    setView(centerOn(cur, posRef.current(focus.id), width / 2, height / 2, Math.max(cur.k, 1.2)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus が変わったときだけ寄せる
  }, [focus]);

  const pathSet = highlightPath && highlightPath.length ? new Set(highlightPath) : null;
  const pathEdges = highlightPath ? pathPairs(highlightPath) : new Set<string>();
  const activeId = hovered ?? cursor ?? selectedId;
  const near = !pathSet && activeId && visibleIds.has(activeId) ? neighborsOf(activeId, visibleEdges) : null;
  const nodeDim = (id: string) => (pathSet ? !pathSet.has(id) : near ? id !== activeId && !near.has(id) : false);
  const edgeHot = (e: GraphEdge) => (pathSet ? pathEdges.has(pairKey(e.source, e.target)) : near ? e.source === activeId || e.target === activeId : false);
  const emphasizing = Boolean(pathSet || near);
  const offsets = edgeOffsets(visibleEdges);

  function onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = (e.target as Element).closest?.("[data-node-id]");
    const id = el?.getAttribute("data-node-id") ?? undefined;
    drag.current = id ? { mode: "node", id, sx: e.clientX ?? 0, sy: e.clientY ?? 0, origin: pos(id), moved: false } : { mode: "pan", sx: e.clientX ?? 0, sy: e.clientY ?? 0, origin: v, moved: false };
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // 取得できない環境では捕捉なしで続ける
    }
  }
  function onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX ?? 0) - d.sx;
    const dy = (e.clientY ?? 0) - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved && d.mode === "node") setView(v); // ノードを動かす間は自動の全体表示を止める
    d.moved = true;
    if (d.mode === "pan") {
      const o = d.origin as View;
      setView({ k: o.k, x: o.x + dx, y: o.y + dy });
    } else if (d.id) {
      const o = d.origin as Point;
      const id = d.id;
      const k = viewRef.current.k;
      setMoved((m) => ({ key: layoutKey, pos: { ...(m.key === layoutKey ? m.pos : {}), [id]: { x: o.x + dx / k, y: o.y + dy / k } } }));
    }
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    if (d.mode === "node" && d.id) onSelect?.(d.id === selectedId ? null : d.id);
    else if (d.mode === "pan" && selectedId) onSelect?.(null);
  }

  function zoomCenter(factor: number) {
    setView(zoomAt(v, factor, width / 2, height / 2));
  }
  function moveCursor(step: number) {
    if (!visibleNodes.length) return;
    const i = visibleNodes.findIndex((n) => n.id === (cursor ?? selectedId));
    const next = visibleNodes[(i < 0 ? (step > 0 ? 0 : visibleNodes.length - 1) : i + step + visibleNodes.length) % visibleNodes.length];
    setCursor(next.id);
    const p = pos(next.id);
    const sx = p.x * v.k + v.x;
    const sy = p.y * v.k + v.y;
    if (sx < 24 || sy < 24 || sx > width - 24 || sy > height - 24) setView(centerOn(v, p, width / 2, height / 2));
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return; // ツールバーのボタン操作は除く
    if (e.key === "ArrowRight" || e.key === "ArrowDown") moveCursor(1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") moveCursor(-1);
    else if ((e.key === "Enter" || e.key === " ") && cursor) onSelect?.(cursor);
    else if (e.key === "Escape") {
      setCursor(null);
      onSelect?.(null);
    } else if (e.key === "+" || e.key === "=") zoomCenter(1.25);
    else if (e.key === "-" || e.key === "_") zoomCenter(0.8);
    else if (e.key === "0") setView(null);
    else return;
    e.preventDefault();
  }

  const describe = (id: string) => {
    const n = byId.get(id);
    if (!n) return "";
    return `${n.label}（${styles[n.type ?? ""]?.label ?? "その他"}）・つながり ${degree.get(id) ?? 0} 件`;
  };
  const statusText = cursor ? describe(cursor) : selectedId ? `選択中: ${describe(selectedId)}` : "";
  const labelOf = (id: string) => byId.get(id)?.label ?? id;
  const showLabels = v.k >= 0.55;
  const tipNode = hovered && visibleIds.has(hovered) && !drag.current?.moved ? byId.get(hovered) : undefined;

  const edgeEls = visibleEdges.map((e, i) => {
    const hot = edgeHot(e);
    const a = pos(e.source);
    const b = pos(e.target);
    const sa = byId.get(e.source) as GraphNode;
    const sb = byId.get(e.target) as GraphNode;
    const ra = radius(sa);
    const rb = radius(sb);
    let geo: { d: string; label: Point; end: Point; dir: Point };
    if (e.source === e.target) {
      const r = ra;
      const s = { x: a.x - r * 0.6, y: a.y - r * 0.8 };
      const t = { x: a.x + r * 0.6, y: a.y - r * 0.8 - 2 };
      geo = { d: `M${s.x},${s.y}C${a.x - r * 2.6},${a.y - r * 3.6} ${a.x + r * 2.6},${a.y - r * 3.6} ${t.x},${t.y}`, label: { x: a.x, y: a.y - r * 3 }, end: t, dir: { x: -0.45, y: 0.9 } };
    } else geo = edgeGeometry(a, b, offsets[i], ra, rb);
    const color = hot ? (pathSet ? "#2563eb" : "#334155") : "#94a3b8";
    const showLabel = e.label && (edgeLabels === "always" || (edgeLabels === "hover" && hot));
    const { end, dir } = geo;
    const head = `M${end.x},${end.y}L${end.x - dir.x * 7 - dir.y * 3.5},${end.y - dir.y * 7 + dir.x * 3.5}L${end.x - dir.x * 7 + dir.y * 3.5},${end.y - dir.y * 7 - dir.x * 3.5}Z`;
    return {
      hot,
      el: (
        <g key={e.id ?? `${e.source}->${e.target}#${i}`} opacity={emphasizing && !hot ? 0.15 : 1}>
          <path d={geo.d} fill="none" stroke={color} strokeWidth={hot ? 2.2 : 1.2} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
          {directed && <path d={head} fill={color} />}
          {showLabel && (
            <text x={geo.label.x} y={geo.label.y} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="#334155" stroke="#ffffff" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
              {e.label}
            </text>
          )}
        </g>
      ),
    };
  });

  const nodeEls = visibleNodes.map((n) => {
    const p = pos(n.id);
    const style = styles[n.type ?? ""];
    const r = radius(n);
    const dim = nodeDim(n.id);
    const emphasized = n.id === activeId || n.id === selectedId || (pathSet?.has(n.id) ?? false) || (near?.has(n.id) ?? false);
    return {
      dim,
      el: (
        <g
          key={n.id}
          data-node-id={n.id}
          transform={`translate(${p.x},${p.y})`}
          opacity={dim ? 0.2 : 1}
          className="cursor-pointer"
          onPointerEnter={() => setHovered(n.id)}
          onPointerLeave={() => setHovered((h) => (h === n.id ? null : h))}
        >
          <title>{`${n.label}（${style.label}）`}</title>
          {n.id === selectedId && <path d={shapePath(style.shape, r + 5)} fill={style.color} opacity={0.22} />}
          <path d={shapePath(style.shape, r)} fill={style.color} stroke="#ffffff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          {n.id === cursor && <path d={shapePath(style.shape, r + 4)} fill="none" stroke="#0f172a" strokeWidth={1.5} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />}
          {(showLabels || emphasized) && (
            <text y={r + 12} textAnchor="middle" fontSize={11} fontWeight={n.id === selectedId ? 600 : 400} fill="#0f172a" stroke="#ffffff" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
              {truncate(n.label, 16)}
            </text>
          )}
        </g>
      ),
    };
  });

  const btn = "flex h-8 w-8 items-center justify-center rounded-md text-sm text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";
  const tipPos = tipNode ? pos(tipNode.id) : null;

  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="sr-only">{title}</figcaption>
      <div
        ref={ref}
        role="application"
        aria-roledescription="ナレッジグラフ"
        aria-label={title}
        aria-describedby={`${uid}-help`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setCursor(null)}
        className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50 outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        style={{ height }}
      >
        <svg
          ref={svgRef}
          width={width}
          height={height}
          aria-hidden="true"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (drag.current = null)}
          className="block select-none"
          style={{ touchAction: "none", cursor: drag.current?.mode === "pan" && drag.current.moved ? "grabbing" : "grab" }}
        >
          <defs>
            <pattern id={`${uid.replace(/[^a-zA-Z0-9_-]/g, "")}-dots`} width={24} height={24} patternUnits="userSpaceOnUse" patternTransform={`translate(${v.x % 24},${v.y % 24})`}>
              <circle cx={1} cy={1} r={1} fill="#cbd5e1" />
            </pattern>
          </defs>
          <rect width={width} height={height} fill={`url(#${uid.replace(/[^a-zA-Z0-9_-]/g, "")}-dots)`} />
          <g transform={`translate(${v.x},${v.y}) scale(${v.k})`}>
            {edgeEls.filter((x) => !x.hot).map((x) => x.el)}
            {edgeEls.filter((x) => x.hot).map((x) => x.el)}
            {nodeEls.filter((x) => x.dim).map((x) => x.el)}
            {nodeEls.filter((x) => !x.dim).map((x) => x.el)}
          </g>
        </svg>
        {visibleNodes.length === 0 && <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">表示するノードがありません</p>}
        {tipNode && tipPos && (
          <div
            className="pointer-events-none absolute z-10 max-w-56 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-lg"
            style={{ left: Math.min(Math.max(4, tipPos.x * v.k + v.x + 14), Math.max(4, width - 200)), top: Math.max(4, tipPos.y * v.k + v.y - 12) }}
          >
            <p className="font-semibold text-slate-900">{tipNode.label}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-slate-600">
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: styles[tipNode.type ?? ""].color }} />
              {styles[tipNode.type ?? ""].label}・つながり {degree.get(tipNode.id) ?? 0} 件
            </p>
          </div>
        )}
        <div className="absolute right-2 top-2 flex flex-col rounded-lg border border-slate-200 bg-white/90 p-0.5 shadow-sm backdrop-blur">
          <button type="button" className={btn} aria-label="拡大" title="拡大（+）" onClick={() => zoomCenter(1.25)}>
            ＋
          </button>
          <button type="button" className={btn} aria-label="縮小" title="縮小（−）" onClick={() => zoomCenter(0.8)}>
            －
          </button>
          <button type="button" className={btn} aria-label="全体を表示" title="全体を表示（0）" onClick={() => setView(null)}>
            ⤢
          </button>
          <button
            type="button"
            className={btn}
            aria-label="配置し直す"
            title="配置し直す"
            onClick={() => {
              setSeed((s) => s + 1);
              setView(null);
            }}
          >
            ↻
          </button>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-500">
        <span>
          {visibleNodes.length} ノード・{visibleEdges.length} 関係
        </span>
        <span id={`${uid}-help`}>ドラッグで移動・ホイールで拡大縮小・←→ で選んで Enter</span>
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {statusText}
      </p>
      <ul className="sr-only" aria-label={`${title}の関係`}>
        {visibleEdges.map((e, i) => (
          <li key={e.id ?? `${e.source}->${e.target}#${i}`}>{`${labelOf(e.source)} ${e.label ? `（${e.label}）` : ""}→ ${labelOf(e.target)}`}</li>
        ))}
      </ul>
    </figure>
  );
}
