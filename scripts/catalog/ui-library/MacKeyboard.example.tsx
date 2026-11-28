import { useState } from "react";
import { MacKeyboard } from "./MacKeyboard";

export default function Demo() {
  const [sound, setSound] = useState(false);
  const [count, setCount] = useState(0);
  return (
    <div className="space-y-3 overflow-x-auto p-4">
      <div className="flex items-center gap-4 text-sm text-slate-600">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={sound}
            onChange={(e) => setSound(e.target.checked)}
          />
          クリック音を鳴らす
        </label>
        <span>押した回数: {count}</span>
      </div>
      <MacKeyboard
        unit={34}
        sound={sound}
        onKeyPress={() => setCount((c) => c + 1)}
      />
      <p className="text-xs text-slate-500">
        お手元のキーボードを押すと、同じキーが沈みます。
      </p>
    </div>
  );
}
