import { useState } from "react";
import { Toolbar, ToolbarButton, ToolbarSeparator, ToolbarToggle } from "./Toolbar";

export default function Demo() {
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [align, setAlign] = useState<"left" | "center" | "right">("left");
  return (
    <div className="space-y-3">
      <Toolbar aria-label="書式">
        <ToolbarToggle pressed={bold} onPressedChange={setBold} aria-label="太字" className="font-bold">
          B
        </ToolbarToggle>
        <ToolbarToggle pressed={italic} onPressedChange={setItalic} aria-label="斜体" className="italic">
          I
        </ToolbarToggle>
        <ToolbarSeparator />
        {(["left", "center", "right"] as const).map((a) => (
          <ToolbarToggle key={a} pressed={align === a} onPressedChange={() => setAlign(a)}>
            {{ left: "左", center: "中央", right: "右" }[a]}
          </ToolbarToggle>
        ))}
        <ToolbarSeparator />
        <ToolbarButton disabled>画像</ToolbarButton>
        <ToolbarButton onClick={() => alert("リンクを挿入")}>リンク</ToolbarButton>
      </Toolbar>
      <p className={["text-sm text-slate-700", bold ? "font-bold" : "", italic ? "italic" : "", { left: "text-left", center: "text-center", right: "text-right" }[align]].join(" ")}>サンプルの文章です。</p>
    </div>
  );
}
