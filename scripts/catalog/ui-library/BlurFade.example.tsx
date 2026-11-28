import { BlurFade } from "./BlurFade";

const cards = ["企画", "設計", "開発", "テスト", "公開", "改善"];

export default function Demo() {
  return (
    <div className="space-y-6 p-6">
      <BlurFade delay={0.1}>
        <h3 className="text-2xl font-bold text-slate-900">ようこそ 👋</h3>
      </BlurFade>
      <BlurFade delay={0.25}>
        <p className="text-slate-600">
          スクロールして表示範囲に入ると、ぼかしから順に浮かび上がります。
        </p>
      </BlurFade>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map((c, i) => (
          <BlurFade key={c} delay={0.3 + i * 0.08}>
            <div className="flex h-24 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-100 to-sky-100 font-semibold text-indigo-900">
              {c}
            </div>
          </BlurFade>
        ))}
      </div>
    </div>
  );
}
