import { BubbleChart, ScatterChart } from "./ScatterChart";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-10">
      <ScatterChart
        title="身長と体重"
        xLabel="身長 (cm)"
        yLabel="体重 (kg)"
        series={[
          {
            name: "男性",
            points: [
              { x: 168, y: 62 },
              { x: 172, y: 68 },
              { x: 175, y: 70 },
              { x: 180, y: 76 },
              { x: 165, y: 58 },
              { x: 178, y: 72 },
            ],
          },
          {
            name: "女性",
            points: [
              { x: 155, y: 48 },
              { x: 158, y: 52 },
              { x: 160, y: 50 },
              { x: 163, y: 55 },
              { x: 166, y: 57 },
              { x: 152, y: 46 },
            ],
          },
        ]}
      />
      <BubbleChart
        title="地域別の売上と顧客数"
        xLabel="顧客数（人）"
        yLabel="売上（万円）"
        zLabel="店舗数"
        formatZ={(v) => `${v} 店`}
        xFromZero
        yFromZero
        series={[
          {
            name: "地域",
            points: [
              { x: 1200, y: 3400, z: 12, label: "北エリア" },
              { x: 800, y: 2100, z: 6, label: "南エリア" },
              { x: 2400, y: 5200, z: 20, label: "中央エリア" },
              { x: 600, y: 900, z: 3, label: "西エリア" },
            ],
          },
        ]}
      />
    </div>
  );
}
