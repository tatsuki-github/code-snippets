import { useState } from "react";
import { CheckboxCard, RadioCardGroup } from "./ChoiceCard";

const plans = [
  {
    value: "free",
    label: "フリー",
    description: "個人での利用に。スニペット 100 件まで",
    icon: "🌱",
    addon: "¥0",
  },
  {
    value: "pro",
    label: "プロ",
    description: "無制限のスニペットと共有リンク",
    icon: "🚀",
    addon: "¥980/月",
  },
  {
    value: "team",
    label: "チーム",
    description: "メンバー管理と監査ログ（準備中）",
    icon: "👥",
    addon: "¥4,800/月",
    disabled: true,
  },
];

export default function Demo() {
  const [plan, setPlan] = useState("pro");
  const [backup, setBackup] = useState(true);
  const [support, setSupport] = useState(false);

  return (
    <div className="max-w-2xl space-y-6">
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">プラン</h3>
        <RadioCardGroup
          aria-label="プラン"
          name="plan"
          options={plans}
          value={plan}
          onValueChange={setPlan}
          columns={3}
        />
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">オプション</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <CheckboxCard
            label="自動バックアップ"
            description="毎日 3:00 に全データを保存します"
            icon="💾"
            addon="+¥200"
            checked={backup}
            onCheckedChange={setBackup}
          />
          <CheckboxCard
            label="優先サポート"
            description="平日 1 営業日以内に回答します"
            icon="🎧"
            addon="+¥500"
            checked={support}
            onCheckedChange={setSupport}
          />
        </div>
      </section>
      <p className="text-sm text-slate-600">
        選択中: {plans.find((p) => p.value === plan)?.label}
        {backup && " ＋ 自動バックアップ"}
        {support && " ＋ 優先サポート"}
      </p>
    </div>
  );
}
