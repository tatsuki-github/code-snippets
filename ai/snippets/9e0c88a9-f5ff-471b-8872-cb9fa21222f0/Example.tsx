import { MaskReveal } from "./MaskReveal";

export default function Demo() {
  return (
    <MaskReveal
      aria-label="キャッチコピー"
      revealLabel="本当は、毎日 3 時間を会議に使っている。"
      revealSize={110}
      className="flex h-60 max-w-2xl items-center justify-center rounded-2xl border border-slate-200 bg-white"
      reveal={
        <div className="flex h-full items-center justify-center px-8 text-center text-3xl font-bold text-sky-300">
          本当は、毎日 3 時間を会議に使っている。
        </div>
      }
    >
      <p className="px-8 text-center text-3xl font-bold text-slate-800">
        仕事はうまく回っている。
      </p>
    </MaskReveal>
  );
}
