import { FocusCards } from "./FocusCards";

const tile = (a: string, b: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="300" height="200" fill="url(#g)"/></svg>`)}`;

const cards = [
  { title: "森の小道", src: tile("#86efac", "#166534"), href: "#forest" },
  { title: "雪の峠", src: tile("#e0f2fe", "#64748b"), href: "#snow" },
  { title: "朝の海", src: tile("#7dd3fc", "#1d4ed8"), href: "#sea" },
  { title: "砂丘", src: tile("#fde68a", "#b45309"), href: "#dune" },
  { title: "夜の街", src: tile("#a78bfa", "#1e1b4b"), href: "#city" },
  { title: "花畑", src: tile("#f9a8d4", "#be185d"), href: "#flower" },
];

export default function Demo() {
  return (
    <div className="p-4">
      <FocusCards cards={cards} aria-label="おすすめの旅先" />
    </div>
  );
}
