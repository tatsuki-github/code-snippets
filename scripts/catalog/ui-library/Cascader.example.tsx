import { useState } from "react";
import { Cascader, type CascaderOption } from "./Cascader";

const areas: CascaderOption[] = [
  {
    value: "13",
    label: "東京都",
    children: [
      { value: "13113", label: "渋谷区" },
      { value: "13104", label: "新宿区" },
      { value: "13101", label: "千代田区" },
    ],
  },
  {
    value: "27",
    label: "大阪府",
    children: [
      { value: "27100", label: "大阪市", children: [{ value: "27127", label: "北区" }, { value: "27128", label: "中央区" }] },
      { value: "27140", label: "堺市" },
    ],
  },
  { value: "47", label: "沖縄県", disabled: true },
];

export default function Demo() {
  const [path, setPath] = useState<string[]>(["13", "13113"]);
  const [labels, setLabels] = useState<string[]>([]);
  return (
    <div className="space-y-2">
      <Cascader
        label="勤務地"
        options={areas}
        value={path}
        onChange={(p, l) => {
          setPath(p);
          setLabels(l);
        }}
      />
      <p className="text-sm text-slate-600">値: {path.join(" > ") || "未選択"} {labels.length > 0 && `（${labels.join("・")}）`}</p>
    </div>
  );
}
