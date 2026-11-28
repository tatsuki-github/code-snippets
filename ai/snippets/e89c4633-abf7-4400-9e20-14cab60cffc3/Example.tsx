import { TextRevealCard } from "./TextRevealCard";

export default function Demo() {
  return (
    <div className="max-w-2xl rounded-lg bg-slate-950 p-6">
      <TextRevealCard
        title="ひみつのメッセージ"
        description="カードの上をなぞるか、フォーカスして ← → キーで表示できます"
        text="なぞってみてください"
        revealText="いつもありがとう！"
      />
    </div>
  );
}
