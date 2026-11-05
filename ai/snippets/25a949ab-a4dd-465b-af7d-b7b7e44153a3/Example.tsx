import { useState } from "react";
import { ColorPicker } from "./ColorPicker";

export default function Demo() {
  const [color, setColor] = useState("#3b82f6");

  return (
    <div className="max-w-xs space-y-4">
      <ColorPicker label="テーマカラー" value={color} onChange={setColor} />
      <div className="h-12 rounded-lg" style={{ backgroundColor: color }} />
    </div>
  );
}
