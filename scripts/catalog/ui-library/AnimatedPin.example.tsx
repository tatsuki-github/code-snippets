import { AnimatedPin } from "./AnimatedPin";

export default function Demo() {
  return (
    <div className="flex justify-center p-6">
      <AnimatedPin title="sample.example.com" href="#pin">
        <span className="block w-64">
          <span className="block text-base font-bold">
            サンプル株式会社の採用情報
          </span>
          <span className="mt-1 block text-sm text-slate-400">
            エンジニア・デザイナーを募集しています。
          </span>
          <span className="mt-4 block h-32 rounded-lg bg-gradient-to-br from-violet-500 via-sky-500 to-emerald-400" />
        </span>
      </AnimatedPin>
    </div>
  );
}
