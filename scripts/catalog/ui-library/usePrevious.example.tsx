import { useState } from "react";
import { usePrevious } from "./usePrevious";

export default function Demo() {
  const [count, setCount] = useState(0);
  const prev = usePrevious(count);
  const direction = prev === undefined || prev === count ? "—" : count > prev ? "▲ 増加" : "▼ 減少";

  return (
    <div className="space-y-2 text-sm text-slate-700">
      <p>
        現在: {count} / 直前: {prev ?? "なし"} / {direction}
      </p>
      <div className="flex gap-2">
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1 hover:bg-slate-50" onClick={() => setCount(count - 1)}>−1</button>
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1 hover:bg-slate-50" onClick={() => setCount(count + 1)}>＋1</button>
      </div>
    </div>
  );
}
