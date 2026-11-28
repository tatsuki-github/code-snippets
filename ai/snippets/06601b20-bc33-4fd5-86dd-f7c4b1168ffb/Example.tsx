import {
  AuroraBackground,
  BackgroundGradient,
  BackgroundGradientAnimation,
} from "./AuroraBackground";

export default function Demo() {
  return (
    <div className="grid max-w-4xl gap-4">
      <AuroraBackground className="h-56 rounded-xl bg-zinc-50">
        <div className="flex h-56 flex-col items-center justify-center gap-1">
          <h3 className="text-3xl font-bold text-slate-900">オーロラの背景</h3>
          <p className="text-sm text-slate-600">帯がゆっくり流れます</p>
        </div>
      </AuroraBackground>
      <div className="grid gap-4 sm:grid-cols-2">
        <BackgroundGradientAnimation className="h-56 rounded-xl">
          <div className="flex h-56 items-center justify-center text-2xl font-bold text-white">
            カーソルを追う光
          </div>
        </BackgroundGradientAnimation>
        <div className="flex items-center justify-center">
          <BackgroundGradient containerClassName="bg-white p-5">
            <p className="text-base font-bold text-slate-900">
              プレミアムプラン
            </p>
            <p className="mt-1 text-sm text-slate-600">
              月額 1,980 円・いつでも解約できます
            </p>
          </BackgroundGradient>
        </div>
      </div>
    </div>
  );
}
