import { ImageCompare } from "./ImageCompare";

// 実際の写真の代わりに、色の違う SVG を data URL で使う
const svg = (fill: string, text: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="${fill}"/><text x="80" y="50" font-size="12" text-anchor="middle" fill="#fff">${text}</text></svg>`)}`;

export default function Demo() {
  return (
    <ImageCompare
      className="max-w-lg"
      before={{ src: svg("#64748b", "外壁 補修前"), alt: "補修前の外壁" }}
      after={{ src: svg("#2563eb", "外壁 補修後"), alt: "補修後の外壁" }}
      labels={["補修前", "補修後"]}
    />
  );
}
