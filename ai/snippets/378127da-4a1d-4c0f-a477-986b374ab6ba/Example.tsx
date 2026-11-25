import { useCallback, useState } from "react";
import { ActionBar } from "./ActionBar";

const files = ["契約書.pdf", "見積書.xlsx", "議事録.docx", "請求書.pdf"];

export default function Demo() {
  const [selected, setSelected] = useState<string[]>([]);
  const clear = useCallback(() => setSelected([]), []);
  return (
    <div className="max-w-md">
      <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
        {files.map((f) => (
          <li key={f} className="px-3 py-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={selected.includes(f)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, f] : s.filter((x) => x !== f)))} />
              {f}
            </label>
          </li>
        ))}
      </ul>
      <ActionBar inline count={selected.length} onClear={clear}>
        <button type="button">ダウンロード</button>
        <button type="button">移動</button>
        <button type="button" className="text-red-300" onClick={() => setSelected([])}>
          削除
        </button>
      </ActionBar>
    </div>
  );
}
