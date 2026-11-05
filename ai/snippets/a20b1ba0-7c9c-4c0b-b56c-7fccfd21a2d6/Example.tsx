import { useState } from "react";
import { Checkbox } from "./Checkbox";

export default function Demo() {
  const [items, setItems] = useState({ a: true, b: false, c: false });
  const values = Object.values(items);
  const all = values.every(Boolean);
  const some = values.some(Boolean) && !all;

  return (
    <div className="space-y-3">
      <Checkbox
        label="すべて選択"
        checked={all}
        indeterminate={some}
        onChange={(e) => setItems({ a: e.target.checked, b: e.target.checked, c: e.target.checked })}
      />
      <div className="ml-7 space-y-2">
        {(["a", "b", "c"] as const).map((k) => (
          <Checkbox
            key={k}
            label={`項目 ${k.toUpperCase()}`}
            description={k === "a" ? "補足説明を表示できます" : undefined}
            checked={items[k]}
            onChange={(e) => setItems({ ...items, [k]: e.target.checked })}
          />
        ))}
      </div>
      <Checkbox label="無効な項目" disabled />
    </div>
  );
}
