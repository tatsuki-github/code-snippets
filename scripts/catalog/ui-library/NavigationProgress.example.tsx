import { useState } from "react";
import {
  NavigationProgress,
  createNavigationProgress,
} from "./NavigationProgress";

const btn =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100";

export default function Demo() {
  // デモでは専用のストアを使う（実アプリでは既定の navigationProgress を import して呼ぶ）
  const [store] = useState(() => createNavigationProgress());
  const [manual, setManual] = useState(30);

  return (
    <div className="max-w-xl space-y-6">
      <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white p-4 pt-6">
        <NavigationProgress store={store} fixed={false} />
        <p className="mb-3 text-sm text-slate-600">
          命令的 API（start / increment / complete / reset）
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => store.start()}>
            開始
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => store.increment(10)}
          >
            ＋10%
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => store.complete()}
          >
            完了
          </button>
          <button type="button" className={btn} onClick={() => store.reset()}>
            リセット
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white p-4 pt-6">
        <NavigationProgress
          progress={manual}
          active={manual < 100}
          fixed={false}
          color="#16a34a"
          aria-label="同期の進み具合"
        />
        <label className="flex items-center gap-3 text-sm text-slate-600">
          React の状態で制御
          <input
            type="range"
            min={0}
            max={100}
            value={manual}
            onChange={(e) => setManual(Number(e.target.value))}
            className="flex-1"
          />
          <span className="w-10 text-right tabular-nums">{manual}%</span>
        </label>
      </div>
    </div>
  );
}
