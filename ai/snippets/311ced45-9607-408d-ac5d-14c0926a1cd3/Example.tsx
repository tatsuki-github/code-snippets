import { useState } from "react";
import { MultiSelect } from "./MultiSelect";

const prefectures = ["北海道", "青森県", "東京都", "神奈川県", "愛知県", "大阪府", "京都府", "福岡県", "沖縄県"].map((p) => ({ value: p, label: p }));

export default function Demo() {
  const [value, setValue] = useState<string[]>(["東京都"]);
  return (
    <div className="max-w-xs">
      <MultiSelect label="対象の都道府県" options={[...prefectures, { value: "海外", label: "海外（対象外）", disabled: true }]} value={value} onChange={setValue} max={5} />
    </div>
  );
}
