import { useState } from "react";
import { RichTextEditor } from "./RichTextEditor";

const initial =
  "<h2>練習メモ</h2><p>今日は <strong>5km ペース走</strong> を行いました。</p><ul><li>アップ 2km</li><li>ペース走 5km</li><li>ダウン 1km</li></ul><blockquote>次回は後半を少し上げる</blockquote>";

export default function Demo() {
  const [html, setHtml] = useState(initial);

  return (
    <div className="max-w-xl space-y-3">
      <RichTextEditor
        defaultValue={initial}
        onChange={setHtml}
        aria-label="練習メモ"
      />
      <details className="rounded-md border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
        <summary className="cursor-pointer select-none">
          onChange で受け取った HTML（サニタイズ済み）
        </summary>
        <pre className="mt-2 whitespace-pre-wrap break-all">{html}</pre>
      </details>
    </div>
  );
}
