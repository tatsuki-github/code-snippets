import { useState } from "react";
import { Drawer } from "./Drawer";

export default function Demo() {
  const [side, setSide] = useState<"left" | "right" | "bottom" | null>(null);
  const btn = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50";

  return (
    <div className="flex gap-2">
      <button className={btn} onClick={() => setSide("left")}>左から</button>
      <button className={btn} onClick={() => setSide("right")}>右から</button>
      <button className={btn} onClick={() => setSide("bottom")}>下から</button>
      <Drawer
        open={side !== null}
        side={side ?? "right"}
        onClose={() => setSide(null)}
        title="フィルター"
        footer={
          <div className="flex justify-end gap-2">
            <button className={btn} onClick={() => setSide(null)}>キャンセル</button>
            <button className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white hover:bg-blue-700" onClick={() => setSide(null)}>適用</button>
          </div>
        }
      >
        <p>ここに内容を配置します。Esc キーか背景クリックで閉じます。</p>
      </Drawer>
    </div>
  );
}
