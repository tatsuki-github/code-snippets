import { CoolMode } from "./CoolMode";

export default function Demo() {
  return (
    <div className="flex max-w-2xl flex-wrap items-center gap-4">
      <CoolMode>
        <button
          type="button"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          押してみる
        </button>
      </CoolMode>
      <CoolMode options={{ particle: ["🎉", "✨", "💖"], count: 6, size: 22 }}>
        <button
          type="button"
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
        >
          長押しで連発
        </button>
      </CoolMode>
      <p className="w-full text-xs text-slate-500">
        Enter / Space
        キーでも粒子が飛びます（動きを減らす設定では表示しません）。
      </p>
    </div>
  );
}
