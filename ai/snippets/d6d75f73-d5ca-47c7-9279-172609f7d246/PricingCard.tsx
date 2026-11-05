/**
 * PricingCard — 料金プランカード（おすすめ表示・機能リスト・月/年切り替え）
 *
 * 設計参考: shadcn/ui blocks(pricing), Vuetify の料金テーブル例
 * - highlighted でおすすめ枠、features は ✓ / — を切り替え可能
 */

import { ReactNode } from "react";

export interface PlanFeature {
  label: string;
  included?: boolean;
}

interface PricingCardProps {
  name: string;
  price: ReactNode;
  period?: string;
  description?: string;
  features: PlanFeature[];
  ctaLabel?: string;
  onSelect?: () => void;
  highlighted?: boolean;
  badge?: string;
  className?: string;
}

export function PricingCard({ name, price, period = "/月", description, features, ctaLabel = "このプランを選ぶ", onSelect, highlighted = false, badge, className = "" }: PricingCardProps) {
  return (
    <section aria-label={`${name}プラン`} className={["relative flex flex-col rounded-2xl border bg-white p-6", highlighted ? "border-blue-600 shadow-lg ring-1 ring-blue-600" : "border-slate-200 shadow-sm", className].join(" ")}>
      {badge && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-blue-600 px-3 py-0.5 text-xs font-semibold text-white">{badge}</span>}
      <h3 className="text-lg font-semibold text-slate-900">{name}</h3>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      <p className="mt-4 flex items-baseline gap-1">
        <span className="text-4xl font-bold tracking-tight text-slate-900">{price}</span>
        <span className="text-sm text-slate-500">{period}</span>
      </p>
      <ul className="mt-6 flex-1 space-y-2 text-sm">
        {features.map((f) => {
          const ok = f.included ?? true;
          return (
            <li key={f.label} className={["flex items-start gap-2", ok ? "text-slate-700" : "text-slate-400"].join(" ")}>
              <span aria-hidden="true" className={ok ? "text-emerald-500" : "text-slate-300"}>
                {ok ? "✓" : "—"}
              </span>
              <span>
                {f.label}
                {!ok && <span className="sr-only">（含まれません）</span>}
              </span>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onSelect} className={["mt-6 w-full rounded-md py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2", highlighted ? "bg-blue-600 text-white hover:bg-blue-700" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"].join(" ")}>
        {ctaLabel}
      </button>
    </section>
  );
}
