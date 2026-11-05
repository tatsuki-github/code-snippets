/**
 * StatCard — KPI 表示カード（増減バッジ・スパークライン付き）
 *
 * 設計参考: Material UI / shadcn ダッシュボード例の Card, Vuetify v-card + v-sparkline
 * - delta の正負で色と矢印を切り替え、inverse で「減るほど良い」指標にも対応
 */

import { ReactNode } from "react";

interface StatCardProps {
  label: string;
  value: ReactNode;
  delta?: number;
  deltaSuffix?: string;
  inverse?: boolean;
  icon?: ReactNode;
  trend?: number[];
  className?: string;
}

function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const w = 96;
  const h = 32;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 2 - ((v - min) / (max - min || 1)) * (h - 4)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className={positive ? "text-emerald-500" : "text-red-500"}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function StatCard({ label, value, delta, deltaSuffix = "%", inverse = false, icon, trend, className = "" }: StatCardProps) {
  const good = delta === undefined ? true : inverse ? delta <= 0 : delta >= 0;

  return (
    <div className={["rounded-xl border border-slate-200 bg-white p-5 shadow-sm", className].join(" ")}>
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-slate-900">{value}</p>
      <div className="mt-3 flex items-end justify-between">
        {delta !== undefined ? (
          <span className={["inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", good ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"].join(" ")}>
            <span aria-hidden="true">{delta >= 0 ? "▲" : "▼"}</span>
            <span className="sr-only">{delta >= 0 ? "増加" : "減少"}</span>
            {Math.abs(delta)}
            {deltaSuffix}
          </span>
        ) : (
          <span />
        )}
        {trend && <Sparkline data={trend} positive={good} />}
      </div>
    </div>
  );
}
