import { LiquidGlass } from "./LiquidGlass";

const stripes =
  "repeating-linear-gradient(45deg, #f97316 0 18px, #fbbf24 18px 36px, #22d3ee 36px 54px, #6366f1 54px 72px)";

export default function Demo() {
  return (
    <div
      className="relative flex h-72 max-w-2xl items-center justify-center overflow-hidden rounded-2xl p-6"
      style={{ background: stripes }}
    >
      <span
        aria-hidden="true"
        className="absolute left-10 top-8 h-24 w-24 rounded-full bg-pink-500"
      />
      <span
        aria-hidden="true"
        className="absolute bottom-6 right-12 h-20 w-40 rounded-full bg-emerald-400"
      />
      <LiquidGlass className="w-72">
        <div className="space-y-2 p-6 text-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wider">
            サンプル株式会社
          </p>
          <p className="text-2xl font-bold">山田 太郎</p>
          <p className="text-sm">デザイン部 / プロダクトデザイナー</p>
        </div>
      </LiquidGlass>
    </div>
  );
}
