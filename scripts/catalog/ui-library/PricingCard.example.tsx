import { useState } from "react";
import { PricingCard } from "./PricingCard";

export default function Demo() {
  const [yearly, setYearly] = useState(false);
  const price = (m: number) => `¥${(yearly ? Math.round(m * 0.8) : m).toLocaleString()}`;

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
        年払い（20%オフ）
      </label>
      <div className="grid gap-6 sm:grid-cols-2">
        <PricingCard name="Starter" price={price(0)} description="個人向け" features={[{ label: "プロジェクト 3 件" }, { label: "コミュニティサポート" }, { label: "優先サポート", included: false }]} />
        <PricingCard name="Pro" price={price(1980)} highlighted badge="おすすめ" description="チーム向け" features={[{ label: "プロジェクト無制限" }, { label: "メンバー管理" }, { label: "優先サポート" }]} />
      </div>
    </div>
  );
}
