import { useState } from "react";
import { CountUp } from "./CountUp";

export default function Demo() {
  const [revenue, setRevenue] = useState(1280000);

  return (
    <div className="space-y-3">
      <p className="text-3xl font-bold text-slate-900">
        <CountUp value={revenue} format={(n) => `¥${Math.round(n).toLocaleString()}`} />
      </p>
      <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50" onClick={() => setRevenue(Math.round(Math.random() * 5000000))}>
        値を変更
      </button>
    </div>
  );
}
