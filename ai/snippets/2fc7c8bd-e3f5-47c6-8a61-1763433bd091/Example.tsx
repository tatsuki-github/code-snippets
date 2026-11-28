import {
  GlowingStarsCard,
  GlowingStarsDescription,
  GlowingStarsTitle,
} from "./GlowingStars";

export default function Demo() {
  return (
    <div className="flex max-w-md items-center justify-center bg-slate-900 p-6">
      <GlowingStarsCard>
        <GlowingStarsTitle>次の段階へ</GlowingStarsTitle>
        <div className="flex items-end justify-between gap-3">
          <GlowingStarsDescription>
            カードにカーソルを乗せると、星が左から順に光ります。
          </GlowingStarsDescription>
          <a
            href="#plans"
            className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
          >
            プランを見る
          </a>
        </div>
      </GlowingStarsCard>
    </div>
  );
}
