import { useState } from "react";
import {
  Collapse,
  Transition,
  TransitionPreset,
  transitionPresets,
} from "./Transition";

const PRESETS = Object.keys(transitionPresets) as TransitionPreset[];

export default function Demo() {
  const [shown, setShown] = useState(true);
  const [preset, setPreset] = useState<TransitionPreset>("scale");
  const [log, setLog] = useState("—");
  const [open, setOpen] = useState(false);
  return (
    <div className="max-w-md space-y-5 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="tr-demo-preset" className="text-xs text-slate-500">
          プリセット
        </label>
        <select
          id="tr-demo-preset"
          value={preset}
          onChange={(e) => setPreset(e.target.value as TransitionPreset)}
          className="rounded-md border border-slate-300 px-2 py-1"
        >
          {PRESETS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-white"
        >
          {shown ? "隠す" : "表示する"}
        </button>
        <span className="text-xs text-slate-500">最後のイベント: {log}</span>
      </div>
      <div className="h-24">
        <Transition
          mounted={shown}
          transition={preset}
          duration={250}
          onEntered={() => setLog("onEntered")}
          onExited={() => setLog("onExited")}
        >
          <div className="rounded-xl bg-gradient-to-br from-indigo-500 to-sky-400 p-4 text-white shadow-lg">
            新着のお知らせが 3 件あります
          </div>
        </Transition>
      </div>
      <div className="rounded-lg border border-slate-200">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="tr-demo-collapse"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 font-medium"
        >
          配送について
          <span aria-hidden="true">{open ? "−" : "+"}</span>
        </button>
        <Collapse in={open} id="tr-demo-collapse">
          <div className="space-y-1 px-4 pb-4 text-slate-600">
            <p>ご注文から 2〜3 営業日で発送します。</p>
            <p>離島・一部地域は追加で 1〜2 日かかります。</p>
          </div>
        </Collapse>
      </div>
    </div>
  );
}
