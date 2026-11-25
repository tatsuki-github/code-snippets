import { useState } from "react";
import { Toggle, ToggleGroup } from "./ToggleGroup";

export default function Demo() {
  const [muted, setMuted] = useState(false);
  const [days, setDays] = useState<string[]>(["mon", "wed"]);
  const [sort, setSort] = useState<string | null>("new");
  return (
    <div className="space-y-4">
      <Toggle pressed={muted} onPressedChange={setMuted}>
        {muted ? "通知オフ" : "通知オン"}
      </Toggle>
      <div>
        <p className="mb-1 text-sm text-slate-600">配送曜日（複数選択）</p>
        <ToggleGroup
          type="multiple"
          aria-label="配送曜日"
          value={days}
          onChange={setDays}
          options={[
            { value: "mon", label: "月" },
            { value: "tue", label: "火" },
            { value: "wed", label: "水" },
            { value: "thu", label: "木" },
            { value: "fri", label: "金" },
            { value: "sat", label: "土", disabled: true },
          ]}
        />
      </div>
      <div>
        <p className="mb-1 text-sm text-slate-600">並び順（もう一度押すと解除）</p>
        <ToggleGroup
          type="single"
          aria-label="並び順"
          value={sort}
          onChange={setSort}
          options={[
            { value: "new", label: "新しい順" },
            { value: "popular", label: "人気順" },
          ]}
        />
      </div>
    </div>
  );
}
