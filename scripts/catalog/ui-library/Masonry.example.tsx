import { Masonry } from "./Masonry";

const cards = [
  { title: "春の新作", h: 120, c: "bg-rose-100" },
  { title: "週末セール", h: 200, c: "bg-amber-100" },
  { title: "店舗のお知らせ", h: 90, c: "bg-emerald-100" },
  { title: "スタッフのおすすめ", h: 160, c: "bg-sky-100" },
  { title: "お客様の声", h: 240, c: "bg-violet-100" },
  { title: "配送について", h: 110, c: "bg-slate-100" },
  { title: "ギフト特集", h: 180, c: "bg-lime-100" },
];

export default function Demo() {
  return (
    <Masonry minColumnWidth={180} gap={12}>
      {cards.map((c) => (
        <article key={c.title} className={["rounded-lg p-4", c.c].join(" ")} style={{ height: c.h }}>
          <h3 className="text-sm font-semibold text-slate-800">{c.title}</h3>
        </article>
      ))}
    </Masonry>
  );
}
