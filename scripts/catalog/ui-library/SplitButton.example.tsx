import { useState } from "react";
import { ButtonGroup, SplitButton } from "./SplitButton";

export default function Demo() {
  const [log, setLog] = useState("");
  const [view, setView] = useState("月");
  return (
    <div className="space-y-4">
      <SplitButton
        rememberLast
        actions={[
          { key: "send", label: "送信", onSelect: () => setLog("送信しました") },
          { key: "schedule", label: "予約送信", onSelect: () => setLog("予約送信しました") },
          { key: "draft", label: "下書き保存", onSelect: () => setLog("下書きに保存しました") },
        ]}
      />
      <ButtonGroup aria-label="表示期間">
        {["日", "週", "月"].map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={["border border-slate-300 px-3 py-1.5 text-sm", view === v ? "bg-slate-800 text-white" : "bg-white text-slate-700 hover:bg-slate-50"].join(" ")}
          >
            {v}
          </button>
        ))}
      </ButtonGroup>
      <p className="text-sm text-slate-600">{log || "まだ操作していません"}</p>
    </div>
  );
}
