import { useState } from "react";
import { AnimatedThemeToggler, type ThemeMode } from "./AnimatedThemeToggler";

export default function Demo() {
  const [mode, setMode] = useState<ThemeMode | null>(null);
  return (
    <div className="flex items-center gap-3 p-4 text-sm text-slate-700 dark:text-slate-200">
      <AnimatedThemeToggler onChange={setMode} />
      <span>
        {mode
          ? `いまは${mode === "dark" ? "ダーク" : "ライト"}モードです`
          : "押すと配色が切り替わります"}
      </span>
    </div>
  );
}
