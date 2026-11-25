import { useState } from "react";
import { SpeedDial } from "./SpeedDial";

export default function Demo() {
  const [last, setLast] = useState("");
  return (
    <div className="relative h-72 rounded-lg border border-dashed border-slate-300">
      <p className="p-4 text-sm text-slate-600">最後の操作: {last || "なし"}</p>
      <SpeedDial
        className="absolute bottom-4 right-4"
        label="新規作成"
        actions={[
          { label: "見積書", icon: "見", onSelect: () => setLast("見積書") },
          { label: "請求書", icon: "請", onSelect: () => setLast("請求書") },
          { label: "納品書", icon: "納", onSelect: () => setLast("納品書") },
        ]}
      />
    </div>
  );
}
