import { AnimatedGridPattern } from "./AnimatedGridPattern";

export default function Demo() {
  return (
    <AnimatedGridPattern
      numSquares={20}
      maxOpacity={0.35}
      className="h-64 max-w-2xl rounded-xl border border-slate-200 bg-white"
      style={{
        maskImage:
          "radial-gradient(ellipse at center, #000 40%, transparent 80%)",
      }}
    >
      <div className="flex h-64 flex-col items-center justify-center gap-2 text-center">
        <h3 className="text-2xl font-bold text-slate-900">
          サンプル株式会社の新サービス
        </h3>
        <p className="text-sm text-slate-500">
          升目がランダムに点いて消える背景
        </p>
      </div>
    </AnimatedGridPattern>
  );
}
