import { useState } from "react";
import { ContributionHeatmap, type DayCount } from "./ContributionHeatmap";

// 再現できる疑似乱数で、平日に多い問い合わせ件数を作る
const data: DayCount[] = (() => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const out: DayCount[] = [];
  const end = Date.UTC(2026, 10, 24);
  for (let i = 0; i < 365; i++) {
    const d = new Date(end - i * 86_400_000);
    const weekday = d.getUTCDay() % 6 !== 0;
    out.push({ date: d.toISOString().slice(0, 10), count: rnd() < (weekday ? 0.85 : 0.2) ? Math.floor(rnd() * (weekday ? 12 : 3)) : 0 });
  }
  return out;
})();

export default function Demo() {
  const [picked, setPicked] = useState("");
  return (
    <div>
      <ContributionHeatmap data={data} end="2026-11-24" onSelect={(d, c) => setPicked(`${d}: ${c} 件`)} />
      <p className="mt-2 text-sm text-slate-600">{picked || "マスを選ぶと件数を表示します"}</p>
    </div>
  );
}
