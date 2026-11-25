import { useState } from "react";
import { useThrottle, useThrottledCallback } from "./useThrottle";

export default function Demo() {
  const [text, setText] = useState("");
  const preview = useThrottle(text, 500);
  const [calls, setCalls] = useState(0);
  const onMove = useThrottledCallback(() => setCalls((c) => c + 1), 300);
  return (
    <div className="max-w-md space-y-4">
      <div>
        <input aria-label="本文" value={text} onChange={(e) => setText(e.target.value)} placeholder="入力すると 0.5 秒ごとにプレビューが追従します" className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm" />
        <p className="mt-1 text-sm text-slate-600">プレビュー: {preview}</p>
      </div>
      <div onPointerMove={onMove} className="flex h-24 items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-600">
        ここでマウスを動かす（処理は 0.3 秒に 1 回: {calls} 回）
      </div>
    </div>
  );
}
