import { useState } from "react";
import { LinkBox, LinkOverlay } from "./LinkOverlay";

const POSTS = [
  {
    id: "a",
    title: "アクセシブルなカードの作り方",
    date: "2026-11-20",
    tag: "デザイン",
  },
  {
    id: "b",
    title: "フォーム検証をブラウザ標準に任せる",
    date: "2026-11-12",
    tag: "フロントエンド",
  },
];

export default function Demo() {
  const [saved, setSaved] = useState<string[]>([]);
  return (
    <div className="grid max-w-2xl gap-4 text-sm sm:grid-cols-2">
      {POSTS.map((p) => (
        <LinkBox
          as="article"
          key={p.id}
          className="rounded-xl border border-slate-200 p-4 transition-shadow hover:shadow-md motion-reduce:transition-none"
        >
          <div
            aria-hidden="true"
            className="mb-3 h-24 rounded-lg bg-gradient-to-br from-sky-300 to-indigo-400"
          />
          <time dateTime={p.date} className="text-xs text-slate-500">
            {p.date}
          </time>
          <h3 className="mt-1 font-semibold text-slate-900">
            <LinkOverlay href={`#post-${p.id}`}>{p.title}</LinkOverlay>
          </h3>
          <div className="mt-3 flex items-center justify-between">
            <a
              href={`#tag-${p.tag}`}
              className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-200"
            >
              #{p.tag}
            </a>
            <button
              type="button"
              aria-pressed={saved.includes(p.id)}
              onClick={() =>
                setSaved((s) =>
                  s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id],
                )
              }
              className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
            >
              {saved.includes(p.id) ? "保存済み" : "あとで読む"}
            </button>
          </div>
        </LinkBox>
      ))}
    </div>
  );
}
