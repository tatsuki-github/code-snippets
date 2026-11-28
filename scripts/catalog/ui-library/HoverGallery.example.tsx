import { HoverGallery } from "./HoverGallery";

const item = (bg: string, label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="${bg}"/><rect x="90" y="70" width="120" height="160" rx="18" fill="#fff" fill-opacity=".85"/><text x="150" y="160" font-size="22" text-anchor="middle" fill="#334155">${label}</text></svg>`)}`;

const images = [
  { src: item("#fecaca", "正面"), alt: "マグカップ（正面）" },
  { src: item("#bfdbfe", "横"), alt: "マグカップ（横から）" },
  { src: item("#bbf7d0", "上"), alt: "マグカップ（上から）" },
  { src: item("#fde68a", "箱"), alt: "パッケージ" },
];

export default function Demo() {
  return (
    <div className="p-4">
      <HoverGallery images={images} aria-label="陶器のマグカップ" />
      <p className="mt-3 text-sm font-semibold text-slate-900">
        陶器のマグカップ
      </p>
      <p className="text-sm text-slate-600">2,400 円（税込）</p>
    </div>
  );
}
