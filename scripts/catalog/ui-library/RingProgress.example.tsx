import { useState } from "react";
import {
  AnimatedCircularProgress,
  RingProgress,
  SemiCircleProgress,
} from "./RingProgress";

export default function Demo() {
  const [value, setValue] = useState(42);

  return (
    <div className="flex flex-wrap items-end gap-8">
      <figure className="flex flex-col items-center gap-2">
        <RingProgress
          size={140}
          thickness={14}
          roundCaps
          aria-label="ストレージの内訳"
          sections={[
            { value: 38, color: "#2563eb", tooltip: "コード 38%" },
            { value: 22, color: "#16a34a", tooltip: "画像 22%" },
            { value: 12, color: "#f59e0b", tooltip: "その他 12%" },
          ]}
          label={
            <span>
              <span className="block text-xl font-bold text-slate-800">
                72%
              </span>
              <span className="text-xs text-slate-500">使用中</span>
            </span>
          }
        />
        <figcaption className="text-xs text-slate-500">
          区間にカーソルを合わせると内訳
        </figcaption>
      </figure>

      <figure className="flex flex-col items-center gap-2">
        <SemiCircleProgress
          value={value}
          size={180}
          thickness={14}
          color="#16a34a"
          aria-label="今月の目標達成率"
          label={
            <span className="text-lg font-semibold text-slate-800">
              {value}%
            </span>
          }
        />
        <figcaption className="text-xs text-slate-500">今月の目標</figcaption>
      </figure>

      <figure className="flex flex-col items-center gap-2">
        <AnimatedCircularProgress
          value={value}
          aria-label="アップロード"
          primaryColor="#7c3aed"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setValue((v) => Math.max(0, v - 15))}
            className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100"
          >
            −15
          </button>
          <button
            type="button"
            onClick={() => setValue((v) => Math.min(100, v + 15))}
            className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100"
          >
            ＋15
          </button>
        </div>
      </figure>
    </div>
  );
}
