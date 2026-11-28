import { useRef } from "react";
import { ScrollProgress } from "./ScrollProgress";

export default function Demo() {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={box}
      className="h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white"
    >
      <ScrollProgress
        target={box}
        position="sticky"
        aria-label="記事を読み進めた割合"
      />
      <article className="space-y-4 p-6">
        <h3 className="text-lg font-bold text-slate-900">記事のタイトル</h3>
        {Array.from({ length: 12 }, (_, i) => (
          <p key={i} className="text-sm leading-relaxed text-slate-600">
            段落 {i + 1}
            。スクロールすると、上端のバーが読み進めた分だけ伸びます。
          </p>
        ))}
      </article>
    </div>
  );
}
