import { useState } from "react";
import { DropdownMenu } from "./DropdownMenu";

export default function Demo() {
  const [last, setLast] = useState("まだ操作していません");

  return (
    <div className="space-y-3">
      <DropdownMenu
        trigger={<>操作 ▾</>}
        items={[
          { type: "item", label: "編集", shortcut: "E", onSelect: () => setLast("編集") },
          { type: "item", label: "複製", shortcut: "D", onSelect: () => setLast("複製") },
          { type: "item", label: "アーカイブ（準備中）", disabled: true, onSelect: () => {} },
          { type: "separator" },
          { type: "item", label: "削除", danger: true, onSelect: () => setLast("削除") },
        ]}
      />
      <p className="text-sm text-slate-500">実行: {last}</p>
    </div>
  );
}
