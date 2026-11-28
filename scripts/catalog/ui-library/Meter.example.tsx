import { useState } from "react";
import { Meter } from "./Meter";

export default function Demo() {
  const [used, setUsed] = useState(72);
  return (
    <div className="max-w-sm space-y-5">
      <Meter
        label="ストレージ使用量"
        value={used}
        max={100}
        low={60}
        high={85}
        optimum={0}
        formatValue={(v) => `${v} GB / 100 GB`}
      />
      <label className="block text-xs text-slate-500">
        使用量を変える
        <input
          type="range"
          min={0}
          max={100}
          value={used}
          onChange={(e) => setUsed(Number(e.target.value))}
          className="mt-1 w-full"
        />
      </label>
      <Meter
        label="パスワードの強さ"
        value={3}
        min={0}
        max={4}
        low={2}
        high={3}
        optimum={4}
        formatValue={(v) =>
          ["とても弱い", "弱い", "普通", "強い", "とても強い"][v]
        }
        size="sm"
      />
      <Meter
        label="満足度スコア"
        value={82}
        low={40}
        high={70}
        optimum={100}
        size="lg"
      />
    </div>
  );
}
