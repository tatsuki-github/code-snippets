import { RadarChart } from "./RadarChart";

export default function Demo() {
  return (
    <RadarChart
      title="製品の評価（5 点満点）"
      axes={["価格", "性能", "デザイン", "サポート", "使いやすさ", "耐久性"]}
      max={5}
      levels={5}
      series={[
        { name: "製品 A", values: [4, 3.5, 4.5, 3, 4, 3.5] },
        { name: "製品 B", values: [3, 4.5, 3, 4, 3.5, 4.5] },
      ]}
    />
  );
}
