import { CardItem, CometCard, TiltCard, WobbleCard } from "./TiltCard";

export default function Demo() {
  return (
    <div className="flex flex-wrap items-start gap-8 p-6">
      <TiltCard className="w-72 border border-slate-200 bg-white p-5 shadow-lg">
        <CardItem
          translateZ={40}
          as="h3"
          className="text-lg font-bold text-slate-900"
        >
          夏のセール
        </CardItem>
        <CardItem
          translateZ={30}
          as="p"
          className="mt-1 text-sm text-slate-600"
        >
          全商品 20% オフ。8 月 31 日まで。
        </CardItem>
        <CardItem
          translateZ={60}
          className="mt-4 h-32 rounded-lg bg-gradient-to-br from-amber-300 to-rose-400"
        />
        <CardItem
          translateZ={20}
          as="a"
          href="#sale"
          className="mt-4 inline-block rounded bg-slate-900 px-3 py-1.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          商品を見る
        </CardItem>
      </TiltCard>
      <CometCard className="w-56 bg-gradient-to-br from-slate-800 to-indigo-900 p-5 text-white">
        <p className="text-xs text-indigo-200">会員証</p>
        <p className="mt-10 text-lg font-semibold">山田 太郎</p>
        <p className="text-xs text-indigo-200">No. 0012-3456</p>
      </CometCard>
      <WobbleCard className="w-72">
        <h3 className="text-lg font-bold">チームの生産性を上げる</h3>
        <p className="mt-2 text-sm text-indigo-100">
          タスク・予定・資料を 1 か所にまとめます。
        </p>
      </WobbleCard>
    </div>
  );
}
