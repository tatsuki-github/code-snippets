import { useState } from "react";
import { CheckboxGroup } from "./CheckboxGroup";

const NOTIFY = [
  { value: "mail", label: "メール", description: "週 1 回のまとめ" },
  { value: "push", label: "プッシュ通知" },
  { value: "sms", label: "SMS" },
  {
    value: "security",
    label: "セキュリティのお知らせ",
    description: "安全のため常に送信されます",
    disabled: true,
  },
];

export default function Demo() {
  const [value, setValue] = useState(["mail", "security"]);
  return (
    <div className="grid max-w-2xl gap-8 md:grid-cols-2">
      <CheckboxGroup
        label="通知の受け取り方"
        description="一部だけ選ぶと親が「―」になります"
        options={NOTIFY}
        value={value}
        onChange={setValue}
        name="notify"
      />
      <div className="space-y-3">
        <CheckboxGroup
          label="表示する列"
          orientation="horizontal"
          withSelectAll={false}
          defaultValue={["name", "date"]}
          options={[
            { value: "name", label: "名前" },
            { value: "date", label: "日付" },
            { value: "amount", label: "金額" },
          ]}
        />
        <p className="text-xs text-slate-500">
          選択中: {value.join(", ") || "なし"}
        </p>
      </div>
    </div>
  );
}
