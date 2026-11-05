import { useState } from "react";
import { SegmentedControl } from "./SegmentedControl";

export default function Demo() {
  const [view, setView] = useState("list");
  const [range, setRange] = useState("week");

  return (
    <div className="space-y-4">
      <SegmentedControl
        aria-label="表示形式"
        value={view}
        onChange={setView}
        segments={[
          { value: "list", label: "リスト" },
          { value: "grid", label: "グリッド" },
          { value: "map", label: "マップ", disabled: true },
        ]}
      />
      <SegmentedControl
        aria-label="期間"
        size="sm"
        fullWidth
        value={range}
        onChange={setRange}
        segments={[
          { value: "day", label: "日" },
          { value: "week", label: "週" },
          { value: "month", label: "月" },
        ]}
      />
    </div>
  );
}
