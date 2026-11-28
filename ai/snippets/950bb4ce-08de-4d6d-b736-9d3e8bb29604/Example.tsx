import { useRef } from "react";
import { TracingBeam } from "./TracingBeam";

const posts = [
  {
    tag: "お知らせ",
    title: "新しいエディターを公開しました",
    body: "見出しや表を、ドラッグだけで並べ替えられるようになりました。",
  },
  {
    tag: "改善",
    title: "検索が速くなりました",
    body: "1 万件の資料でも、1 秒以内に結果が表示されます。",
  },
  {
    tag: "修正",
    title: "通知が二重に届く不具合を直しました",
    body: "一部の環境で同じ通知が 2 回届いていた問題を修正しました。",
  },
];

export default function Demo() {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={box}
      className="h-96 overflow-y-auto rounded-xl border border-slate-200 bg-white py-8"
    >
      <TracingBeam scrollContainer={box}>
        <div className="space-y-12 pr-6">
          {posts.map((p) => (
            <article key={p.title}>
              <span className="rounded-full bg-slate-900 px-3 py-1 text-xs text-white">
                {p.tag}
              </span>
              <h3 className="mt-3 text-xl font-bold text-slate-900">
                {p.title}
              </h3>
              {Array.from({ length: 4 }, (_, i) => (
                <p
                  key={i}
                  className="mt-3 text-sm leading-relaxed text-slate-600"
                >
                  {p.body}
                </p>
              ))}
            </article>
          ))}
        </div>
      </TracingBeam>
    </div>
  );
}
