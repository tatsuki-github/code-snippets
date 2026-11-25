import { TableOfContents, type TocItem } from "./TableOfContents";

const items: TocItem[] = [
  { id: "toc-intro", label: "はじめに" },
  { id: "toc-setup", label: "初期設定" },
  { id: "toc-setup-account", label: "アカウント作成", level: 3 },
  { id: "toc-usage", label: "使い方" },
  { id: "toc-faq", label: "よくある質問" },
];

export default function Demo() {
  return (
    <div className="flex gap-8">
      <article className="flex-1 space-y-10">
        {items.map((i) => {
          const H = i.level === 3 ? "h3" : "h2";
          return (
            <section key={i.id}>
              <H id={i.id} className="scroll-mt-4 text-lg font-semibold text-slate-900">
                {i.label}
              </H>
              <p className="mt-2 h-64 text-slate-600">本文がここに入ります。</p>
            </section>
          );
        })}
      </article>
      <aside className="hidden w-48 md:block">
        <div className="sticky top-4">
          <TableOfContents items={items} />
        </div>
      </aside>
    </div>
  );
}
