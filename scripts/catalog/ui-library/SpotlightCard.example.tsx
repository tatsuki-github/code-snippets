import { CardSpotlight, MagicCard, NeonGradientCard } from "./SpotlightCard";

export default function Demo() {
  return (
    <div className="grid gap-6 p-4 sm:grid-cols-3">
      <MagicCard>
        <h3 className="font-semibold text-slate-900">マジックカード</h3>
        <p className="mt-1 text-sm text-slate-600">
          カーソルの位置に光が出ます。
        </p>
        <a
          href="#magic"
          className="mt-3 inline-block text-sm text-indigo-600 underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          詳しく見る
        </a>
      </MagicCard>
      <CardSpotlight>
        <h3 className="font-semibold">スポットライト</h3>
        <ul className="mt-2 space-y-1 text-sm text-slate-300">
          <li>・毎月のレポートを自動作成</li>
          <li>・チームで共有</li>
        </ul>
        <button
          type="button"
          className="mt-3 rounded bg-sky-500 px-3 py-1 text-sm text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
        >
          試してみる
        </button>
      </CardSpotlight>
      <NeonGradientCard>
        <h3 className="font-semibold">ネオンカード</h3>
        <p className="mt-1 text-sm text-slate-600">
          縁がネオンのように光ります。
        </p>
      </NeonGradientCard>
    </div>
  );
}
