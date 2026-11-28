import { useState } from "react";
import { Indicator, Ribbon } from "./Indicator";

const Bell = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="22"
    height="22"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0" />
  </svg>
);

export default function Demo() {
  const [count, setCount] = useState(5);
  return (
    <div className="space-y-6 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-6">
        <Indicator count={count} label={`未読 ${count} 件`}>
          <button
            type="button"
            aria-label="通知"
            className="rounded-md p-1.5 text-slate-700 hover:bg-slate-100"
          >
            {Bell}
          </button>
        </Indicator>
        <Indicator
          count={120}
          max={99}
          color="indigo"
          label="メッセージ 99 件以上"
        >
          <span className="inline-flex size-10 items-center justify-center rounded-lg bg-slate-100">
            ✉
          </span>
        </Indicator>
        <Indicator
          dot
          processing
          color="green"
          position="bottom-end"
          offset={5}
          label="オンライン"
        >
          <span
            aria-hidden="true"
            className="block size-11 rounded-full bg-gradient-to-br from-amber-300 to-rose-400"
          />
        </Indicator>
        <Indicator content="新" color="amber" position="top-start">
          <span className="inline-flex h-10 items-center rounded-md border border-slate-300 px-3">
            お知らせ
          </span>
        </Indicator>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="rounded border border-slate-300 px-2"
            onClick={() => setCount((c) => Math.max(0, c - 1))}
          >
            −
          </button>
          <button
            type="button"
            className="rounded border border-slate-300 px-2"
            onClick={() => setCount((c) => c + 1)}
          >
            ＋
          </button>
          <span className="text-xs text-slate-500">0 になると消えます</span>
        </div>
      </div>
      <Ribbon text="おすすめ" color="red" className="max-w-xs">
        <div className="rounded-xl border border-slate-200 p-4">
          <p className="font-semibold">スタンダードプラン</p>
          <p className="mt-1 text-slate-500">月額 1,980 円・5 名まで</p>
        </div>
      </Ribbon>
    </div>
  );
}
