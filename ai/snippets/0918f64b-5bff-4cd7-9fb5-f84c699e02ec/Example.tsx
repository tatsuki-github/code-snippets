import { useState } from "react";
import { Combobox } from "./Combobox";

const PREFS = ["北海道", "青森県", "東京都", "神奈川県", "愛知県", "大阪府", "京都府", "福岡県", "熊本県", "沖縄県"].map((p) => ({
  value: p,
  label: p,
}));

export default function Demo() {
  const [pref, setPref] = useState<string | null>("熊本県");

  return (
    <div className="max-w-xs space-y-3">
      <Combobox label="都道府県" options={PREFS} value={pref} onChange={setPref} />
      <p className="text-sm text-slate-500">選択: {pref ?? "未選択"}</p>
    </div>
  );
}
