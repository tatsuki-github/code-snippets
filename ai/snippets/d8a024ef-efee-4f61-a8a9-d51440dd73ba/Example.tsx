import { GlareCard, GlareHover } from "./GlareCard";

export default function Demo() {
  return (
    <div className="flex flex-wrap items-start gap-8 p-6">
      <GlareCard>
        <div className="flex h-full flex-col justify-end bg-gradient-to-br from-indigo-600 via-purple-700 to-slate-900 p-5">
          <p className="text-xs text-indigo-200">限定カード</p>
          <p className="text-xl font-bold">星空プレミアム</p>
        </div>
      </GlareCard>
      <GlareHover className="w-64 rounded-xl border border-slate-200 bg-white p-5 shadow">
        <h3 className="font-semibold text-slate-900">プレミアムプラン</h3>
        <p className="mt-1 text-sm text-slate-600">
          月額 1,200 円で全機能が使えます。
        </p>
        <button
          type="button"
          className="mt-3 rounded bg-slate-900 px-3 py-1.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          申し込む
        </button>
      </GlareHover>
    </div>
  );
}
