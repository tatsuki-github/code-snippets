import {
  BorderBeam,
  GlowingEffect,
  HoverBorderGradient,
  MovingBorderButton,
  ShineBorder,
} from "./MovingBorder";

export default function Demo() {
  return (
    <div className="space-y-6 rounded-xl bg-slate-900 p-6">
      <div className="flex flex-wrap items-center gap-4">
        <MovingBorderButton>プランを比較</MovingBorderButton>
        <HoverBorderGradient>ベータ版に参加</HoverBorderGradient>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="relative rounded-xl border border-slate-700 bg-slate-950 p-5 text-slate-200">
          <BorderBeam radius={12} />
          <h3 className="font-semibold">自動バックアップ</h3>
          <p className="mt-1 text-sm text-slate-400">
            毎日 3:00 に保存します。
          </p>
        </div>
        <div className="relative rounded-xl bg-slate-950 p-5 text-slate-200">
          <ShineBorder />
          <h3 className="font-semibold">チーム共有</h3>
          <p className="mt-1 text-sm text-slate-400">
            メンバーを招待して一緒に編集。
          </p>
        </div>
        <div className="relative rounded-xl border border-slate-800 bg-slate-950 p-5 text-slate-200">
          <GlowingEffect />
          <h3 className="font-semibold">近づくと光る</h3>
          <p className="mt-1 text-sm text-slate-400">
            カーソルを縁に寄せてください。
          </p>
        </div>
      </div>
    </div>
  );
}
