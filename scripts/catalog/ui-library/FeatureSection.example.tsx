import { FeatureSection } from "./FeatureSection";

const svg = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const features = [
  {
    title: "全文検索",
    description: "資料・議事録・チャットをまとめて検索できます。",
    icon: svg("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4"),
  },
  {
    title: "自動要約",
    description: "長い会議の記録から要点を 3 行にまとめます。",
    icon: svg("M4 6h16M4 12h10M4 18h7"),
  },
  {
    title: "権限管理",
    description: "部署ごとに見られる範囲を細かく設定できます。",
    icon: svg("M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"),
  },
  {
    title: "通知",
    description: "担当のタスクが更新されたらすぐにお知らせします。",
    icon: svg("M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"),
  },
  {
    title: "外部連携",
    description: "カレンダーやストレージと数クリックでつながります。",
    icon: svg(
      "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
    ),
  },
  {
    title: "監査ログ",
    description: "誰がいつ何をしたかを 1 年間保存します。",
    icon: svg("M9 5h10v14H9zM5 9h4M5 13h4M5 17h4"),
  },
];

export default function Demo() {
  return (
    <div className="space-y-6 bg-white">
      <FeatureSection
        title="必要な機能がそろっています"
        description="導入したその日から使える機能をまとめました。"
        features={features}
      />
      <FeatureSection
        features={features.slice(0, 4)}
        columns={4}
        variant="cards"
      />
    </div>
  );
}
