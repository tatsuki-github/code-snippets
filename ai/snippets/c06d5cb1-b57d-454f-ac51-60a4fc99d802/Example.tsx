import {
  PulsatingButton,
  RainbowButton,
  ShimmerButton,
  ShinyButton,
} from "./ShimmerButton";

export default function Demo() {
  return (
    <div className="flex flex-wrap items-center gap-4 p-4">
      <ShimmerButton>無料で始める</ShimmerButton>
      <ShinyButton>資料をダウンロード</ShinyButton>
      <RainbowButton>新機能を見る</RainbowButton>
      <PulsatingButton>今すぐ申し込む</PulsatingButton>
      <ShimmerButton disabled>準備中</ShimmerButton>
    </div>
  );
}
