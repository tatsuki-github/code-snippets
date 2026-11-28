import { Treemap, WaffleChart } from "./Treemap";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-8">
      <Treemap
        title="部門別の予算（万円）"
        formatValue={(v) => `${v.toLocaleString("ja-JP")} 万円`}
        data={[
          { label: "開発", value: 4200 },
          { label: "営業", value: 2600 },
          { label: "マーケティング", value: 1800 },
          { label: "サポート", value: 1200 },
          { label: "管理", value: 800 },
          { label: "研究", value: 600 },
          { label: "その他", value: 300 },
        ]}
      />
      <WaffleChart
        title="通勤手段の割合"
        formatValue={(v) => `${v} 人`}
        data={[
          { label: "電車", value: 46 },
          { label: "自転車", value: 21 },
          { label: "車", value: 18 },
          { label: "徒歩", value: 15 },
        ]}
      />
    </div>
  );
}
