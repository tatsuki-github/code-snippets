import { useState } from "react";
import { useDocumentVisibility } from "./useDocumentVisibility";

export default function Demo() {
  const [log, setLog] = useState<string[]>([]);
  const { visible } = useDocumentVisibility({
    minHiddenMs: 3000,
    onVisible: (ms) => setLog((l) => [`${Math.round(ms / 1000)} 秒ぶりに戻ったので最新データを取り直しました`, ...l].slice(0, 5)),
    onHidden: () => setLog((l) => ["タブが裏に回りました（自動更新を停止）", ...l].slice(0, 5)),
  });
  return (
    <div className="max-w-md space-y-2 text-sm">
      <p>
        状態: <span className={visible ? "text-emerald-700" : "text-slate-500"}>{visible ? "表示中" : "非表示"}</span>
      </p>
      <p className="text-slate-500">別のタブに 3 秒以上切り替えてから戻ってください。</p>
      <ul className="list-disc pl-5 text-slate-700">
        {log.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </div>
  );
}
