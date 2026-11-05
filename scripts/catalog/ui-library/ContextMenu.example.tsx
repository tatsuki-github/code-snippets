import { useState } from "react";
import { ContextMenu } from "./ContextMenu";

export default function Demo() {
  const [log, setLog] = useState("右クリックしてください");

  return (
    <ContextMenu
      items={[
        { label: "開く", onSelect: () => setLog("開く") },
        { label: "名前を変更", onSelect: () => setLog("名前を変更") },
        { label: "削除", danger: true, onSelect: () => setLog("削除") },
      ]}
    >
      <div className="flex h-32 max-w-sm items-center justify-center rounded-xl border-2 border-dashed border-slate-300 text-sm text-slate-500">{log}</div>
    </ContextMenu>
  );
}
