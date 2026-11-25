import { useState } from "react";
import { TreeSelect, type TreeNode } from "./TreeSelect";

const departments: TreeNode[] = [
  {
    value: "sales",
    label: "営業本部",
    children: [
      { value: "sales-east", label: "東日本営業部" },
      { value: "sales-west", label: "西日本営業部" },
    ],
  },
  {
    value: "dev",
    label: "開発本部",
    children: [
      { value: "dev-web", label: "Web 開発部" },
      { value: "dev-app", label: "アプリ開発部" },
      { value: "dev-qa", label: "品質保証部", disabled: true },
    ],
  },
  { value: "admin", label: "管理部" },
];

export default function Demo() {
  const [value, setValue] = useState<string[]>(["sales-east", "sales-west", "dev-web"]);
  return (
    <div className="space-y-2">
      <TreeSelect label="通知する部署" nodes={departments} value={value} onChange={setValue} />
      <p className="text-sm text-slate-600">選択中の値: {value.join(", ") || "なし"}</p>
    </div>
  );
}
