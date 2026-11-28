import { SankeyChart } from "./SankeyChart";

export default function Demo() {
  return (
    <div className="max-w-2xl">
      <SankeyChart
        title="流入経路から申し込みまで（人）"
        formatValue={(v) => `${v.toLocaleString("ja-JP")} 人`}
        nodes={[
          { id: "search", label: "検索" },
          { id: "sns", label: "SNS" },
          { id: "ad", label: "広告" },
          { id: "top", label: "トップページ" },
          { id: "lp", label: "特集ページ" },
          { id: "signup", label: "申し込み", color: "#009E73" },
          { id: "leave", label: "離脱", color: "#94a3b8" },
        ]}
        links={[
          { source: "search", target: "top", value: 520 },
          { source: "search", target: "lp", value: 180 },
          { source: "sns", target: "top", value: 140 },
          { source: "sns", target: "lp", value: 260 },
          { source: "ad", target: "lp", value: 300 },
          { source: "top", target: "signup", value: 120 },
          { source: "top", target: "leave", value: 540 },
          { source: "lp", target: "signup", value: 210 },
          { source: "lp", target: "leave", value: 530 },
        ]}
      />
    </div>
  );
}
