import { useState } from "react";
import { shortestPath } from "./graphLayout";
import { KnowledgeGraph, type GraphEdge, type GraphNode } from "./KnowledgeGraph";

const nodes: GraphNode[] = [
  { id: "p1", label: "佐藤 美咲", type: "人" },
  { id: "p2", label: "高橋 健", type: "人" },
  { id: "p3", label: "伊藤 彩", type: "人" },
  { id: "t1", label: "検索基盤の刷新", type: "案件" },
  { id: "t2", label: "問い合わせ自動応答", type: "案件" },
  { id: "d1", label: "検索基盤 設計書 v2", type: "文書" },
  { id: "d2", label: "評価レポート 10月", type: "文書" },
  { id: "d3", label: "議事録 11/12", type: "文書" },
  { id: "k1", label: "ベクトル検索", type: "技術" },
  { id: "k2", label: "Graph RAG", type: "技術" },
  { id: "k3", label: "Neo4j", type: "技術" },
  { id: "o1", label: "R&D 部", type: "組織" },
  { id: "o2", label: "カスタマーサポート部", type: "組織" },
];

const edges: GraphEdge[] = [
  { source: "p1", target: "o1", label: "所属" },
  { source: "p2", target: "o1", label: "所属" },
  { source: "p3", target: "o2", label: "所属" },
  { source: "p1", target: "t1", label: "担当" },
  { source: "p2", target: "t1", label: "担当" },
  { source: "p2", target: "t2", label: "担当" },
  { source: "p3", target: "t2", label: "依頼" },
  { source: "t1", target: "d1", label: "成果物" },
  { source: "t2", target: "d2", label: "成果物" },
  { source: "d3", target: "t1", label: "言及" },
  { source: "d3", target: "t2", label: "言及" },
  { source: "t1", target: "k1", label: "採用" },
  { source: "t1", target: "k3", label: "採用" },
  { source: "t2", target: "k2", label: "採用" },
  { source: "k2", target: "k3", label: "利用" },
  { source: "k2", target: "k1", label: "組み合わせ" },
  { source: "d1", target: "k1", label: "言及" },
  { source: "p1", target: "p2", label: "上長" },
  { source: "p2", target: "p1", label: "相談" },
];

export default function Demo() {
  const [selected, setSelected] = useState<string | null>(null);
  const [showPath, setShowPath] = useState(false);
  const path = showPath ? shortestPath(edges, "p3", "k3") : null;
  return (
    <div className="max-w-3xl space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={showPath} onChange={(e) => setShowPath(e.target.checked)} />
          伊藤 彩 → Neo4j の経路を強調
        </label>
        <span className="text-slate-600">選択中: {selected ? nodes.find((n) => n.id === selected)?.label : "なし"}</span>
      </div>
      <KnowledgeGraph
        title="社内ナレッジグラフ"
        nodes={nodes}
        edges={edges}
        types={{ 人: { color: "#0072B2", shape: "circle" }, 文書: { color: "#8C6D00", shape: "square" } }}
        selectedId={selected}
        onSelect={setSelected}
        highlightPath={path}
        height={420}
      />
    </div>
  );
}
