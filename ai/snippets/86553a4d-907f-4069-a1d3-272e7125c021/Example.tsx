import { Cover } from "./Cover";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-6 text-center">
      <h2 className="text-3xl font-bold leading-snug text-slate-900">
        資料づくりを <Cover>光の速さ</Cover> で終わらせる
      </h2>
      <Cover color="#f472b6" seed={4}>
        <button
          type="button"
          className="rounded px-4 py-1.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
        >
          無料で試す
        </button>
      </Cover>
    </div>
  );
}
