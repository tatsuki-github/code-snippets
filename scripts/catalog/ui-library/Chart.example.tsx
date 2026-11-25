import { BarChart, DonutChart, LineChart } from "./Chart";

const months = ["4月", "5月", "6月", "7月", "8月", "9月"];
const yen = (v: number) => `${(v / 10000).toLocaleString("ja-JP")}万`;

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-10">
      <BarChart
        title="月別売上（チャネル別）"
        labels={months}
        stacked
        formatValue={yen}
        series={[
          { name: "店舗", values: [320000, 280000, 350000, 410000, 390000, 360000] },
          { name: "EC", values: [120000, 150000, 180000, 160000, 210000, 240000] },
        ]}
      />
      <LineChart
        title="会員数の推移"
        labels={months}
        area
        series={[
          { name: "有料会員", values: [120, 135, 150, null, 170, 182] },
          { name: "無料会員", values: [800, 860, 910, 950, 1010, 1080] },
        ]}
      />
      <DonutChart
        title="問い合わせの内訳"
        slices={[
          { label: "使い方", value: 42 },
          { label: "不具合", value: 18 },
          { label: "料金", value: 25 },
          { label: "その他", value: 15 },
        ]}
        formatValue={(v) => `${v} 件`}
      />
    </div>
  );
}
