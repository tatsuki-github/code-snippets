import { useState } from "react";
import { ClientOnly, Portal } from "./Portal";

export default function Demo() {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  return (
    <div className="space-y-4 text-sm text-slate-700">
      <div className="overflow-hidden rounded-lg border border-slate-200 p-4">
        <p className="mb-2">
          この枠は overflow: hidden ですが、Portal
          の中身ははみ出しても切れません。
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-white"
        >
          {open ? "お知らせを閉じる" : "お知らせを右下に出す"}
        </button>
      </div>
      {open && (
        <Portal>
          <div
            role="status"
            className="fixed bottom-4 right-4 z-50 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"
          >
            保存しました（Portal で body 直下に描画）
          </div>
        </Portal>
      )}
      <div
        ref={setBox}
        className="min-h-10 rounded-md border border-dashed border-slate-300 p-2"
      />
      {box && (
        <Portal container={box}>
          <span>↑ container を指定して、この枠の中へ描画しました</span>
        </Portal>
      )}
      <ClientOnly fallback={<p className="text-slate-400">読み込み中…</p>}>
        {() => <p>ブラウザの言語設定: {navigator.language}</p>}
      </ClientOnly>
    </div>
  );
}
