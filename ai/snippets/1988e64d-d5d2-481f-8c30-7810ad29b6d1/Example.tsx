import { useState } from "react";
import { NodeDetailPanel, type DetailEdge, type DetailNode } from "./NodeDetailPanel";

const nodes: DetailNode[] = [
  {
    id: "t1",
    label: "検索基盤の刷新",
    type: "案件",
    description: "社内文書の検索を全文検索からベクトル検索と Graph RAG の併用へ切り替える案件。",
    properties: { 状態: "進行中", 期限: "2027-03-31", 予算: 12000000, 公開: false, タグ: ["検索", "RAG"], 備考: "" },
    sources: [
      { title: "検索基盤 設計書 v2", url: "https://example.com/docs/search-v2", excerpt: "第3章 グラフの構築: 文書から人・案件・技術を抽出し、関係を Neo4j に格納する。" },
      { title: "議事録 11/12（社内のみ）" },
    ],
  },
  { id: "p1", label: "佐藤 美咲", type: "人", description: "R&D 部。検索基盤の刷新の責任者。" },
  { id: "p2", label: "高橋 健", type: "人" },
  { id: "d1", label: "検索基盤 設計書 v2", type: "文書" },
  { id: "d3", label: "議事録 11/12", type: "文書" },
  { id: "k1", label: "ベクトル検索", type: "技術" },
  { id: "k3", label: "Neo4j", type: "技術" },
];

const edges: DetailEdge[] = [
  { source: "p1", target: "t1", label: "担当" },
  { source: "p2", target: "t1", label: "担当" },
  { source: "t1", target: "d1", label: "成果物" },
  { source: "d3", target: "t1", label: "言及" },
  { source: "t1", target: "k1", label: "採用" },
  { source: "t1", target: "k3", label: "採用" },
  { source: "p1", target: "p2", label: "上長" },
];

const colors: Record<string, string> = { 人: "#0072B2", 案件: "#E69F00", 文書: "#009E73", 技術: "#D55E00" };

export default function Demo() {
  const [id, setId] = useState<string | null>("t1");
  const node = nodes.find((n) => n.id === id) ?? null;
  return (
    <div className="max-w-sm space-y-2">
      {!node && (
        <button type="button" className="text-sm text-blue-700 underline" onClick={() => setId("t1")}>
          検索基盤の刷新を開く
        </button>
      )}
      <NodeDetailPanel node={node} nodes={nodes} edges={edges} onNavigate={setId} onClose={() => setId(null)} typeColor={(t) => colors[t] ?? "#64748b"} maxPerGroup={1} />
    </div>
  );
}
