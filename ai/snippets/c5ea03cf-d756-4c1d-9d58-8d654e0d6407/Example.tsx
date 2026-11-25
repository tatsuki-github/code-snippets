import { useState } from "react";
import { Menubar } from "./Menubar";

export default function Demo() {
  const [log, setLog] = useState("");
  const [wrap, setWrap] = useState(true);
  return (
    <div className="space-y-3">
      <Menubar
        menus={[
          {
            label: "ファイル",
            items: [
              { type: "item", label: "新規作成", shortcut: "Ctrl+N", onSelect: () => setLog("新規作成") },
              { type: "item", label: "開く…", shortcut: "Ctrl+O", onSelect: () => setLog("開く") },
              { type: "separator" },
              { type: "item", label: "印刷", disabled: true, onSelect: () => setLog("印刷") },
            ],
          },
          {
            label: "編集",
            items: [
              { type: "item", label: "元に戻す", shortcut: "Ctrl+Z", onSelect: () => setLog("元に戻す") },
              { type: "item", label: "やり直す", shortcut: "Ctrl+Y", onSelect: () => setLog("やり直す") },
            ],
          },
          {
            label: "表示",
            items: [{ type: "item", label: "折り返し", checked: wrap, onSelect: () => setWrap((v) => !v) }],
          },
        ]}
      />
      <p className="text-sm text-slate-600">最後の操作: {log || "なし"}</p>
    </div>
  );
}
