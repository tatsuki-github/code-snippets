import { useState } from "react";
import { GraphSearch } from "./GraphSearch";

const nodes = [
  { id: "p1", label: "佐藤 美咲", type: "人", aliases: ["さとう みさき", "Misaki Sato"] },
  { id: "t1", label: "検索基盤の刷新", type: "案件", aliases: ["サーチリニューアル"] },
  { id: "k1", label: "ベクトル検索", type: "技術", aliases: ["Vector Search", "ANN"] },
  { id: "k2", label: "Graph RAG", type: "技術", aliases: ["グラフRAG"] },
  { id: "k3", label: "Neo4j", type: "技術", aliases: ["グラフDB"] },
  { id: "o1", label: "R&D 部", type: "組織", aliases: ["研究開発部"] },
];

const colors: Record<string, string> = { 人: "#0072B2", 案件: "#E69F00", 技術: "#D55E00", 組織: "#CC79A7" };

export default function Demo() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="max-w-sm space-y-3">
      <GraphSearch nodes={nodes} onPick={setPicked} typeColor={(t) => colors[t] ?? "#64748b"} />
      <p className="text-sm text-slate-600">「ｸﾞﾗﾌ」「rag」「さーち」なども探せます。選んだノード: {picked ? nodes.find((n) => n.id === picked)?.label : "なし"}</p>
    </div>
  );
}
