/**
 * KnowledgeGraphExplorer — ナレッジグラフの閲覧画面一式（検索・種類の絞り込み・グラフ・ノードの詳細・2 ノード間の経路）
 *
 * 設計参考: Neo4j Bloom, Kibana Graph, Obsidian Graph view
 * - 同梱の KnowledgeGraph・GraphLegend・NodeDetailPanel・GraphSearch・graphLayout を組み合わせた画面
 * - 検索で選ぶとそのノードを選択してグラフを寄せる。詳細の関係先を押しても同じ
 * - 凡例で種類を隠すと、隠れたノードの選択と経路は解除する
 * - 経路: 起点と終点を選ぶと、辺の数が最小の経路（向きは問わない）を強調し、たどる順を文で出す
 * - 広い画面では右に詳細、狭い画面（スマホ）では下に詳細
 */

import { useMemo, useState } from "react";
import { GraphLegend, countByType } from "./GraphLegend";
import { GraphSearch } from "./GraphSearch";
import { KnowledgeGraph, resolveTypeStyles, type GraphEdge, type NodeTypeStyle } from "./KnowledgeGraph";
import { NodeDetailPanel, type DetailNode } from "./NodeDetailPanel";
import { shortestPath } from "./graphLayout";

export interface ExplorerNode extends DetailNode {
  aliases?: string[];
  size?: number;
}

interface KnowledgeGraphExplorerProps {
  nodes: ExplorerNode[];
  edges: GraphEdge[];
  title: string;
  types?: Record<string, NodeTypeStyle>;
  height?: number;
  className?: string;
}

export function KnowledgeGraphExplorer({ nodes, edges, title, types, height = 480, className = "" }: KnowledgeGraphExplorerProps) {
  const styles = useMemo(() => resolveTypeStyles(nodes, types), [nodes, types]);
  const counts = useMemo(() => countByType(nodes), [nodes]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string } | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const visible = (id: string) => !hidden.includes(byId.get(id)?.type ?? "");
  const visibleEdges = edges.filter((e) => visible(e.source) && visible(e.target));
  const path = from && to && visible(from) && visible(to) ? shortestPath(visibleEdges, from, to) : null;
  const selected = selectedId && visible(selectedId) ? (byId.get(selectedId) ?? null) : null;
  const typeLabel = (t: string) => styles[t]?.label ?? (t || "その他");
  const typeColor = (t: string) => styles[t]?.color ?? "#64748b";
  const sorted = [...nodes].sort((a, b) => a.label.localeCompare(b.label, "ja"));

  function go(id: string) {
    const t = byId.get(id)?.type ?? "";
    if (hidden.includes(t)) setHidden(hidden.filter((h) => h !== t)); // 隠れている種類なら表示に戻す
    setSelectedId(id);
    setFocus({ id });
  }

  const select = "min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30";

  return (
    <section aria-label={title} className={["space-y-3", className].join(" ")}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <GraphSearch nodes={nodes} onPick={go} typeLabel={typeLabel} typeColor={typeColor} className="w-full sm:w-80" />
      </div>
      <GraphLegend items={Object.entries(styles).map(([type, s]) => ({ type, label: s.label, color: s.color, shape: s.shape, count: counts[type] ?? 0 }))} hidden={hidden} onChange={setHidden} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <KnowledgeGraph nodes={nodes} edges={edges} title={title} types={types} hiddenTypes={hidden} selectedId={selected?.id ?? null} onSelect={setSelectedId} highlightPath={path} focus={focus} height={height} />
        <div className="space-y-4">
          <NodeDetailPanel node={selected} nodes={nodes} edges={visibleEdges} onNavigate={go} onClose={() => setSelectedId(null)} typeLabel={typeLabel} typeColor={typeColor} />
          <section aria-label="経路" className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
            <h3 className="mb-2 text-xs font-semibold text-slate-600">2 つのノードをつなぐ経路</h3>
            <div className="flex items-center gap-2">
              <select aria-label="起点" value={from} onChange={(e) => setFrom(e.target.value)} className={select}>
                <option value="">起点</option>
                {sorted.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <span aria-hidden className="text-slate-400">
                →
              </span>
              <select aria-label="終点" value={to} onChange={(e) => setTo(e.target.value)} className={select}>
                <option value="">終点</option>
                {sorted.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <p role="status" className="mt-2 text-slate-700">
              {!from || !to
                ? "起点と終点を選ぶと、つながりをグラフで強調します。"
                : path
                  ? `${path.length - 1} ステップ: ${path.map((id) => byId.get(id)?.label ?? id).join(" → ")}`
                  : "表示中のノードではつながっていません。"}
            </p>
            {(from || to) && (
              <button
                type="button"
                onClick={() => {
                  setFrom("");
                  setTo("");
                }}
                className="mt-1 text-xs text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                経路を消す
              </button>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}
