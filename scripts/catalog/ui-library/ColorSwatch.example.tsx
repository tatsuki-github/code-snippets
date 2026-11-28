import { useState } from "react";
import { ColorSwatch, ColorSwatchPicker } from "./ColorSwatch";

const palette = [
  { value: "#ef4444", label: "赤" },
  { value: "#f97316", label: "オレンジ" },
  { value: "#eab308", label: "黄" },
  { value: "#22c55e", label: "緑" },
  { value: "#0ea5e9", label: "水色" },
  { value: "#6366f1", label: "藍" },
  { value: "#a855f7", label: "紫" },
  { value: "#f8fafc", label: "白" },
  { value: "#0f172a", label: "黒" },
];

export default function Demo() {
  const [color, setColor] = useState<string | null>("#0ea5e9");
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-slate-800">ラベルの色</span>
        <ColorSwatchPicker
          aria-label="ラベルの色"
          options={palette}
          value={color}
          onChange={setColor}
        />
        <p className="text-sm text-slate-600">
          選んだ色: {palette.find((p) => p.value === color)?.label ?? "未選択"}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <ColorSwatch
          color="#1d4ed8"
          label="青（不透明）"
          radius="md"
          size={36}
        />
        <ColorSwatch
          color="rgba(29, 78, 216, 0.4)"
          label="青（40%）"
          radius="md"
          size={36}
        />
        <ColorSwatch
          color="#1d4ed81a"
          label="青（10%）"
          radius="md"
          size={36}
        />
        <ColorSwatch color="transparent" label="透明" radius="md" size={36} />
        <span className="text-xs text-slate-500">
          透明部分はチェッカー柄で表示
        </span>
      </div>
    </div>
  );
}
