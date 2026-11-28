import { CardStack, StackedCards } from "./CardStack";

const voices = [
  {
    id: 1,
    content: "導入して 1 か月で、会議の準備時間が半分になりました。",
    footer: "山田 太郎・営業部",
  },
  {
    id: 2,
    content: "画面が分かりやすく、説明会なしで全員が使い始められました。",
    footer: "佐藤 花子・総務部",
  },
  {
    id: 3,
    content: "サポートの返信が早く、困ったときも安心です。",
    footer: "サンプル株式会社 情報システム課",
  },
];

const tips = [
  {
    id: "a",
    content: "ショートカット Ctrl + K で、どこからでも検索できます。",
  },
  { id: "b", content: "カードをドラッグすると、列の間を移動できます。" },
  { id: "c", content: "右上のベルから、未読のお知らせを確認できます。" },
];

export default function Demo() {
  return (
    <div className="flex flex-wrap gap-12 p-6">
      <CardStack items={voices} aria-label="お客様の声" />
      <StackedCards items={tips} aria-label="使い方のヒント" />
    </div>
  );
}
