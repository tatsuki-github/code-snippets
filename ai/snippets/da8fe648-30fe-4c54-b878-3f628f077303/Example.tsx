import { KeyboardEvent, useState } from "react";
import {
  DirectionProvider,
  logicalArrow,
  useDirection,
  type Direction,
} from "./Direction";

function Steps() {
  const dir = useDirection();
  const [i, setI] = useState(0);
  const steps = ["入力", "確認", "完了"];
  const onKey = (e: KeyboardEvent) => {
    const move = logicalArrow(e.key, dir);
    if (!move) return;
    e.preventDefault();
    setI((v) =>
      Math.max(0, Math.min(steps.length - 1, v + (move === "next" ? 1 : -1))),
    );
  };
  return (
    <div
      dir={dir}
      role="group"
      aria-label="手順"
      tabIndex={0}
      onKeyDown={onKey}
      className="flex gap-2 rounded-md border border-slate-200 p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      {steps.map((s, k) => (
        <span
          key={s}
          aria-current={k === i ? "step" : undefined}
          className={
            k === i
              ? "rounded bg-blue-600 px-2 py-1 text-sm text-white"
              : "rounded px-2 py-1 text-sm text-slate-600"
          }
        >
          {s}
        </span>
      ))}
    </div>
  );
}

export default function Demo() {
  const [dir, setDir] = useState<Direction>("ltr");
  return (
    <div className="max-w-sm space-y-3">
      <button
        type="button"
        onClick={() => setDir((d) => (d === "ltr" ? "rtl" : "ltr"))}
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
      >
        向きを切り替える（いま: {dir}）
      </button>
      <DirectionProvider direction={dir}>
        <Steps />
      </DirectionProvider>
      <p className="text-xs text-slate-500">
        手順の枠にフォーカスして左右の矢印キーで動かします。rtl
        では左右が逆になります。
      </p>
    </div>
  );
}
