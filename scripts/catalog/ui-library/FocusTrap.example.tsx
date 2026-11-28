import { useState } from "react";
import { FocusTrap } from "./FocusTrap";

export default function Demo() {
  const [active, setActive] = useState(false);
  return (
    <div className="max-w-sm space-y-3 text-sm text-slate-700">
      <button
        type="button"
        onClick={() => setActive(true)}
        className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50"
      >
        フォーカスを閉じ込める
      </button>
      <FocusTrap
        active={active}
        className={`space-y-2 rounded-lg border p-4 outline-none ${active ? "border-indigo-500 bg-indigo-50/50" : "border-slate-200"}`}
        onKeyDown={(e) => {
          if (e.key === "Escape") setActive(false);
        }}
      >
        <p className="font-medium">
          {active ? "Tab を押しても枠の外へ出ません（Esc で解除）" : "解除中"}
        </p>
        <input
          data-autofocus
          placeholder="お名前（例: 山田）"
          className="w-full rounded-md border border-slate-300 px-3 py-1.5"
        />
        <input
          placeholder="メールアドレス"
          className="w-full rounded-md border border-slate-300 px-3 py-1.5"
        />
        <button
          type="button"
          onClick={() => setActive(false)}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-white"
        >
          解除する
        </button>
      </FocusTrap>
    </div>
  );
}
