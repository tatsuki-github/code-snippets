import { useState } from "react";
import { Lightbox, LightboxImage } from "./Lightbox";

const svg = (color: string, label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="100%" height="100%" fill="${color}"/><text x="50%" y="50%" fill="white" font-size="48" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`)}`;

const IMAGES: LightboxImage[] = [
  { src: svg("#3b82f6", "Photo 1"), alt: "青い画像", caption: "青" },
  { src: svg("#10b981", "Photo 2"), alt: "緑の画像", caption: "緑" },
  { src: svg("#f59e0b", "Photo 3"), alt: "橙の画像", caption: "橙" },
];

export default function Demo() {
  const [index, setIndex] = useState<number | null>(null);

  return (
    <>
      <div className="grid max-w-md grid-cols-3 gap-2">
        {IMAGES.map((img, i) => (
          <button key={img.src} onClick={() => setIndex(i)} className="overflow-hidden rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
            <img src={img.src} alt={img.alt} className="h-20 w-full object-cover" />
          </button>
        ))}
      </div>
      <Lightbox images={IMAGES} index={index} onIndexChange={setIndex} />
    </>
  );
}
