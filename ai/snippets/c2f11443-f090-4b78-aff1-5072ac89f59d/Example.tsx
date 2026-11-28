import { useState } from "react";
import { FloatingWindow } from "./FloatingWindow";

export default function Demo() {
  const [opened, setOpened] = useState(false);
  const [pos, setPos] = useState({ x: 60, y: 120 });

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpened((o) => !o)}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
      >
        {opened ? "メモを閉じる" : "メモを開く"}
      </button>
      <p className="text-xs text-slate-500">
        位置: x={pos.x}, y={pos.y}（タイトルバーをドラッグ、または ⠿
        にフォーカスして矢印キー）
      </p>
      <FloatingWindow
        opened={opened}
        onClose={() => setOpened(false)}
        title="作業メモ"
        initialPosition={pos}
        onPositionChange={setPos}
        width={300}
      >
        <ul className="list-disc space-y-1 pl-5">
          <li>useDebounce のテストを追加する</li>
          <li>Button のサイズ指定を見直す</li>
          <li>サンプル株式会社向けの資料を確認する</li>
        </ul>
        <p className="mt-3 text-xs text-slate-500">Esc でも閉じられます。</p>
      </FloatingWindow>
    </div>
  );
}
