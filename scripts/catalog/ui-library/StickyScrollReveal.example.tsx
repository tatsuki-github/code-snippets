import { StickyScrollReveal } from "./StickyScrollReveal";

const panel = (from: string, to: string, text: string) => (
  <div
    className="flex h-full min-h-40 w-full items-center justify-center text-lg font-bold text-white"
    style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
  >
    {text}
  </div>
);

const items = [
  {
    title: "共同編集",
    description:
      "同じ資料をチーム全員で同時に編集できます。誰がどこを直しているかもひと目で分かります。",
    content: panel("#06b6d4", "#10b981", "共同編集"),
  },
  {
    title: "リアルタイムの変更",
    description: "変更は保存ボタンなしですぐに全員へ反映されます。",
    content: panel("#f97316", "#eab308", "リアルタイム"),
  },
  {
    title: "変更履歴",
    description: "いつ・誰が・何を変えたかを残し、いつでも元に戻せます。",
    content: panel("#ec4899", "#6366f1", "変更履歴"),
  },
  {
    title: "通知",
    description: "担当の箇所が変わったら、メールやチャットでお知らせします。",
    content: panel("#0ea5e9", "#8b5cf6", "通知"),
  },
];

export default function Demo() {
  return <StickyScrollReveal items={items} height={380} />;
}
