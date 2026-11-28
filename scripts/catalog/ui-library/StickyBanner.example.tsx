import { useRef, useState } from "react";
import { StickyBanner } from "./StickyBanner";

export default function Demo() {
  const box = useRef<HTMLDivElement>(null);
  const [closed, setClosed] = useState(false);
  return (
    <div className="space-y-2">
      <div
        ref={box}
        className="h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white"
      >
        <StickyBanner scrollContainer={box} onDismiss={() => setClosed(true)}>
          新しいダッシュボードを公開しました。{" "}
          <a
            href="#news"
            className="font-semibold underline underline-offset-2"
          >
            詳しく見る
          </a>
        </StickyBanner>
        <div className="space-y-4 p-6">
          {Array.from({ length: 10 }, (_, i) => (
            <p key={i} className="text-sm text-slate-600">
              本文の段落 {i + 1}
              。下へスクロールするとお知らせ帯が隠れ、上へ戻すと現れます。
            </p>
          ))}
        </div>
      </div>
      {closed && (
        <p className="text-xs text-slate-500">お知らせを閉じました。</p>
      )}
    </div>
  );
}
