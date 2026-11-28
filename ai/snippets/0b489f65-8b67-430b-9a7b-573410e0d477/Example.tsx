import { useState } from "react";
import { Overlay } from "./Overlay";

export default function Demo() {
  const [cardOverlay, setCardOverlay] = useState(true);
  const [screen, setScreen] = useState(false);
  return (
    <div className="space-y-4 text-sm text-slate-700">
      <div className="relative h-40 max-w-sm overflow-hidden rounded-xl">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-emerald-300 via-sky-400 to-indigo-500"
        />
        <p className="relative p-4 font-semibold text-white">
          夏のキャンペーン
        </p>
        <Overlay open={cardOverlay} blur={3} opacity={0.45} center radius={12}>
          <button
            type="button"
            onClick={() => setCardOverlay(false)}
            className="rounded-full bg-white px-4 py-1.5 font-medium text-slate-900"
          >
            ネタバレを表示
          </button>
        </Overlay>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setCardOverlay(true)}
          className="rounded-md border border-slate-300 px-3 py-1.5"
        >
          カードを覆い直す
        </button>
        <button
          type="button"
          onClick={() => setScreen(true)}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-white"
        >
          画面全体を覆う
        </button>
      </div>
      <Overlay
        open={screen}
        fixed
        color="#0f172a"
        opacity={0.55}
        blur={2}
        center
        zIndex={60}
        onClose={() => setScreen(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="お知らせ"
          className="max-w-xs rounded-xl bg-white p-5 shadow-xl"
        >
          <p className="font-semibold">幕の外側（暗い部分）を押すと閉じます</p>
          <p className="mt-1 text-slate-500">
            開いている間は背景のスクロールが止まります。
          </p>
          <button
            type="button"
            onClick={() => setScreen(false)}
            className="mt-4 rounded-md bg-indigo-600 px-3 py-1.5 text-white"
          >
            閉じる
          </button>
        </div>
      </Overlay>
    </div>
  );
}
