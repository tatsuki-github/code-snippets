import { useState } from "react";
import { Command, CommandPalette } from "./CommandPalette";

export default function Demo() {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState("まだ実行していません");
  const run = (name: string) => () => setLog(name);

  const commands: Command[] = [
    { id: "new", label: "新規ファイル", group: "ファイル", icon: "＋", shortcut: "N", onRun: run("新規ファイル") },
    { id: "open", label: "ファイルを開く", group: "ファイル", icon: "📂", shortcut: "O", keywords: ["open"], onRun: run("ファイルを開く") },
    { id: "theme", label: "テーマを切り替え", group: "表示", icon: "🌓", keywords: ["dark", "light"], onRun: run("テーマ切り替え") },
    { id: "help", label: "ヘルプ", group: "その他", icon: "？", onRun: run("ヘルプ") },
  ];

  return (
    <div className="space-y-3">
      <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50" onClick={() => setOpen(true)}>
        パレットを開く（Ctrl/⌘+K）
      </button>
      <p className="text-sm text-slate-500">実行: {log}</p>
      <CommandPalette open={open} onOpenChange={setOpen} commands={commands} />
    </div>
  );
}
