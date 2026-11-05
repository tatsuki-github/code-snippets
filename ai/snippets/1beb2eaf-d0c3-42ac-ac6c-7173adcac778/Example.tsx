import { useState } from "react";
import { SearchHighlight } from "./SearchHighlight";

const ROWS = ["React のフックを使いこなす", "Tailwind CSS で作るレスポンシブ UI", "TypeScript の型パズル入門"];

export default function Demo() {
  const [q, setQ] = useState("ui 型");

  return (
    <div className="max-w-sm space-y-3">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="検索語（空白区切り）" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
      <ul className="space-y-1 text-sm text-slate-700">
        {ROWS.map((r) => (
          <li key={r}>
            <SearchHighlight text={r} query={q} />
          </li>
        ))}
      </ul>
    </div>
  );
}
