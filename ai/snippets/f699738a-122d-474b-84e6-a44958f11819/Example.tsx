import { useState } from "react";
import { AreaChart, CompositeChart, type StackMode } from "./AreaChart";

const months = ["4月", "5月", "6月", "7月", "8月", "9月"];
const TYPES: { value: StackMode; label: string }[] = [
  { value: "default", label: "重ねる" },
  { value: "stacked", label: "積み上げ" },
  { value: "percent", label: "100%" },
];

export default function Demo() {
  const [type, setType] = useState<StackMode>("stacked");
  return (
    <div className="max-w-2xl space-y-10">
      <div className="space-y-2">
        <div
          role="group"
          aria-label="表示方法"
          className="inline-flex rounded-md border border-slate-300 p-0.5"
        >
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={type === t.value}
              onClick={() => setType(t.value)}
              className={[
                "rounded px-3 py-1 text-xs",
                type === t.value
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100",
              ].join(" ")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <AreaChart
          title="プラン別の契約数"
          labels={months}
          type={type}
          series={[
            { name: "ライト", values: [120, 132, 150, 158, 170, 182] },
            { name: "スタンダード", values: [80, 92, 96, 110, 118, 130] },
            { name: "プロ", values: [20, 24, 31, 36, 40, 48] },
          ]}
        />
      </div>
      <CompositeChart
        title="来店数と売上"
        labels={months}
        curve="smooth"
        series={[
          {
            name: "来店数（人）",
            type: "bar",
            values: [420, 380, 460, 520, 490, 540],
          },
          {
            name: "目標（人）",
            type: "line",
            values: [450, 450, 480, 480, 500, 500],
          },
          {
            name: "リピーター（人）",
            type: "area",
            values: [180, 170, 210, 240, 230, 260],
          },
        ]}
      />
    </div>
  );
}
