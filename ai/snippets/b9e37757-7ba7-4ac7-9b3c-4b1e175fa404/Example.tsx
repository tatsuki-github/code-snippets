import { Marquee3D } from "./Marquee3D";

const hues = [
  200, 260, 320, 20, 60, 140, 180, 230, 290, 340, 40, 100, 160, 210, 270, 0,
];
const shot = (h: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120"><rect width="160" height="120" fill="hsl(${h},70%,55%)"/><rect x="12" y="12" width="70" height="10" rx="3" fill="#fff" fill-opacity=".8"/><rect x="12" y="30" width="136" height="60" rx="6" fill="#fff" fill-opacity=".35"/></svg>`)}`;

const images = hues.map((h, i) => ({
  src: shot(h),
  alt: `画面イメージ ${i + 1}`,
}));

export default function Demo() {
  return (
    <div className="p-4">
      <Marquee3D images={images} aria-label="作例の画面" />
    </div>
  );
}
