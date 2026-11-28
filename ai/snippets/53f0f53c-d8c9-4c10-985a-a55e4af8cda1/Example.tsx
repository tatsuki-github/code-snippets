import { useState } from "react";
import { Notch } from "./Notch";

export default function Demo() {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative h-72 overflow-hidden rounded-[2rem] border-8 border-slate-800 bg-gradient-to-b from-slate-200 to-slate-100">
      <Notch
        position="absolute"
        label="通知と再生中の音楽"
        collapsed={
          <>
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-emerald-400"
            />
            <span>通知 2 件</span>
          </>
        }
      >
        <ul className="space-y-2 text-sm">
          <li className="rounded-xl bg-white/10 px-3 py-2">
            山田さんから新しいメッセージ
          </li>
          <li className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2">
            <span>
              {playing ? "再生中: サンプル曲" : "一時停止中: サンプル曲"}
            </span>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-pressed={playing}
              className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-black"
            >
              {playing ? "停止" : "再生"}
            </button>
          </li>
        </ul>
      </Notch>
      <p className="absolute bottom-6 left-0 right-0 text-center text-sm text-slate-500">
        上の黒い島を押すと広がります
      </p>
    </div>
  );
}
