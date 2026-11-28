import { BulletChart, GaugeChart, RadialBarChart } from "./GaugeChart";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-8">
      <div className="flex flex-wrap items-center gap-8">
        <GaugeChart
          label="CPU 使用率"
          value={68}
          formatValue={(v) => `${v}%`}
        />
        <RadialBarChart
          title="目標の達成度"
          formatValue={(v) => `${v}%`}
          data={[
            { label: "新規契約", value: 82, max: 100 },
            { label: "継続率", value: 94, max: 100 },
            { label: "満足度", value: 71, max: 100 },
          ]}
        />
      </div>
      <div className="space-y-4">
        <BulletChart
          label="今月の売上（万円）"
          value={720}
          target={800}
          ranges={[
            { to: 500, label: "不足" },
            { to: 800, label: "普通" },
            { to: 1000, label: "良好" },
          ]}
        />
        <BulletChart
          label="顧客満足度（点）"
          value={4.3}
          target={4}
          min={0}
          formatValue={(v) => v.toFixed(1)}
          ranges={[
            { to: 3, label: "低い" },
            { to: 4, label: "普通" },
            { to: 5, label: "高い" },
          ]}
        />
      </div>
    </div>
  );
}
