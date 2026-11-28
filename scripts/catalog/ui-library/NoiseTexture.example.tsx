import { CloudBackground, NoiseBackground, NoiseTexture } from "./NoiseTexture";

export default function Demo() {
  return (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
      <NoiseTexture className="rounded-xl" opacity={0.5}>
        <div className="flex h-40 items-center justify-center bg-gradient-to-br from-amber-200 to-rose-300 text-lg font-bold text-slate-800">
          ざらつき
        </div>
      </NoiseTexture>
      <NoiseBackground className="h-40 rounded-xl">
        <div className="flex h-40 items-center justify-center text-lg font-bold text-white">
          動くグラデーション
        </div>
      </NoiseBackground>
      <CloudBackground className="h-40 rounded-xl">
        <div className="flex h-40 items-center justify-center text-lg font-bold text-white drop-shadow">
          流れる雲
        </div>
      </CloudBackground>
    </div>
  );
}
