import { useState } from "react";
import { RollingNumber } from "./RollingNumber";

export default function Demo() {
  const [visitors, setVisitors] = useState(12890);
  const [sales, setSales] = useState(1234567);
  const btn =
    "rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50";
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-6">
        <div className="flex flex-col">
          <span className="text-xs text-slate-500">来場者数</span>
          <RollingNumber
            value={visitors}
            live
            className="text-4xl font-bold text-slate-900"
          />
        </div>
        <div className="flex flex-col">
          <span className="text-xs text-slate-500">今月の売上</span>
          <RollingNumber
            value={sales}
            formatOptions={{ style: "currency", currency: "JPY" }}
            duration={900}
            className="text-4xl font-bold text-emerald-700"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btn}
          onClick={() => setVisitors((v) => v + 1)}
        >
          +1 人
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setVisitors((v) => v + 137)}
        >
          +137 人
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setSales((v) => v + Math.round(Math.random() * 90000))}
        >
          売上を追加
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setSales((v) => Math.max(0, v - 500000))}
        >
          返金 -500,000
        </button>
      </div>
    </div>
  );
}
