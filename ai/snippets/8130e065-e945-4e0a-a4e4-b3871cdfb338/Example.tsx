import { PieChart, SunburstChart } from "./SunburstChart";

export default function Demo() {
  return (
    <div className="flex max-w-3xl flex-wrap items-start gap-10">
      <SunburstChart
        title="売上の内訳（万円）"
        formatValue={(v) => `${v.toLocaleString("ja-JP")} 万円`}
        data={[
          {
            label: "食品",
            children: [
              { label: "生鮮", value: 320 },
              { label: "加工食品", value: 210 },
              {
                label: "飲料",
                children: [
                  { label: "お茶", value: 60 },
                  { label: "コーヒー", value: 90 },
                ],
              },
            ],
          },
          {
            label: "日用品",
            children: [
              { label: "洗剤", value: 120 },
              { label: "紙製品", value: 140 },
            ],
          },
          { label: "衣料", value: 180 },
        ]}
      />
      <PieChart
        title="端末別のアクセス"
        formatValue={(v) => `${v.toLocaleString("ja-JP")} 件`}
        slices={[
          { label: "スマートフォン", value: 6200 },
          { label: "パソコン", value: 3100 },
          { label: "タブレット", value: 700 },
        ]}
      />
    </div>
  );
}
