import { useState } from "react";
import { Tour } from "./Tour";

export default function Demo() {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<boolean | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button id="tour-new" type="button" className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white">
          新規作成
        </button>
        <input id="tour-search" aria-label="検索" placeholder="検索" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm" />
        <button id="tour-help" type="button" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">
          ヘルプ
        </button>
      </div>
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-blue-700 underline">
        使い方ガイドを始める
      </button>
      {done !== null && <p className="text-sm text-slate-600">{done ? "ガイドを最後まで見ました" : "ガイドをスキップしました"}</p>}
      <Tour
        open={open}
        onClose={(completed) => {
          setOpen(false);
          setDone(completed);
        }}
        steps={[
          { target: "#tour-new", title: "新規作成", content: "見積書や請求書をここから作成します。" },
          { target: "#tour-search", title: "検索", content: "取引先名や番号で書類を探せます。" },
          { target: "#tour-help", title: "ヘルプ", content: "困ったときはここからお問い合わせください。" },
        ]}
      />
    </div>
  );
}
