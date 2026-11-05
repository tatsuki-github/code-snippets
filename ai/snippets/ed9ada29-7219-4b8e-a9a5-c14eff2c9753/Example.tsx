import { useState } from "react";
import { useHotkeys } from "./useHotkeys";

export default function Demo() {
  const [log, setLog] = useState("ショートカットを押してください");

  useHotkeys({
    "mod+s": () => setLog("保存 (mod+s)"),
    "shift+/": () => setLog("ヘルプ (shift+/)"),
    "alt+n": () => setLog("新規 (alt+n)"),
  });

  return (
    <div className="space-y-2 text-sm text-slate-700">
      <p>Ctrl/⌘+S、Shift+/、Alt+N を試してください</p>
      <p className="rounded-md bg-slate-100 px-3 py-2">{log}</p>
    </div>
  );
}
