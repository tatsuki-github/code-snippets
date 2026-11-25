import { useState } from "react";
import { InputGroup } from "./InputGroup";

export default function Demo() {
  const [q, setQ] = useState("");
  return (
    <div className="max-w-sm space-y-3">
      <InputGroup aria-label="単価" addonBefore="¥" addonAfter="円" inputMode="numeric" placeholder="1,000" />
      <InputGroup aria-label="サイト" addonBefore="https://" addonAfter=".co.jp" placeholder="example" />
      <InputGroup
        aria-label="キーワード検索"
        prefix={<span aria-hidden>🔍</span>}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="キーワード"
        suffix={
          q && (
            <button type="button" aria-label="クリア" onClick={() => setQ("")} className="rounded px-1 text-slate-500 hover:bg-slate-100">
              ×
            </button>
          )
        }
      />
      <InputGroup aria-label="重量" invalid addonAfter="kg" defaultValue="-3" />
    </div>
  );
}
