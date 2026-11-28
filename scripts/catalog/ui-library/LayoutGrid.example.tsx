import { LayoutGrid } from "./LayoutGrid";

const scene = (a: string, b: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/></svg>`)}`;

const cards = [
  {
    id: 1,
    title: "湖畔の別荘",
    className: "md:col-span-2",
    thumbnail: scene("#93c5fd", "#1e40af"),
    content: <p>湖を見渡すテラス付き。最大 8 名まで宿泊できます。</p>,
  },
  {
    id: 2,
    title: "森のキャビン",
    thumbnail: scene("#86efac", "#14532d"),
    content: <p>薪ストーブのある小さな小屋です。</p>,
  },
  {
    id: 3,
    title: "海辺のヴィラ",
    thumbnail: scene("#fde68a", "#c2410c"),
    content: <p>目の前がビーチ。夕日がきれいに見えます。</p>,
  },
  {
    id: 4,
    title: "高原のロッジ",
    className: "md:col-span-2",
    thumbnail: scene("#ddd6fe", "#5b21b6"),
    content: <p>標高 1,200m、夏でも涼しく過ごせます。</p>,
  },
];

export default function Demo() {
  return (
    <div className="mx-auto max-w-4xl p-4">
      <LayoutGrid cards={cards} aria-label="宿泊施設" />
    </div>
  );
}
