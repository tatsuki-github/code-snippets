import { useState } from "react";
import { GraphLegend, countByType } from "./GraphLegend";

const nodes = [
  { label: "佐藤 美咲", type: "人" },
  { label: "高橋 健", type: "人" },
  { label: "検索基盤の刷新", type: "案件" },
  { label: "検索基盤 設計書 v2", type: "文書" },
  { label: "議事録 11/12", type: "文書" },
  { label: "評価レポート 10月", type: "文書" },
  { label: "Graph RAG", type: "技術" },
];

export default function Demo() {
  const [hidden, setHidden] = useState<string[]>([]);
  const counts = countByType(nodes);
  const items = [
    { type: "人", color: "#0072B2", shape: "circle" as const, count: counts["人"] },
    { type: "案件", color: "#E69F00", shape: "square" as const, count: counts["案件"] },
    { type: "文書", color: "#009E73", shape: "diamond" as const, count: counts["文書"] },
    { type: "技術", color: "#D55E00", shape: "hexagon" as const, count: counts["技術"] },
  ];
  const shown = nodes.filter((n) => !hidden.includes(n.type));
  return (
    <div className="max-w-md space-y-4">
      <GraphLegend items={items} hidden={hidden} onChange={setHidden} title="ノードの種類" />
      <ul className="list-disc pl-5 text-sm text-slate-700">
        {shown.map((n) => (
          <li key={n.label}>
            {n.label}（{n.type}）
          </li>
        ))}
      </ul>
    </div>
  );
}
