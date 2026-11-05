/**
 * Lightbox — 画像を拡大表示するギャラリービューア
 *
 * 設計参考: Vuetify v-dialog + v-carousel, Material UI ImageList + Modal
 * - ←→ で前後、Esc で閉じる、キャプション・枚数表示、背面スクロール固定
 */

import { useEffect } from "react";
import { createPortal } from "react-dom";

export interface LightboxImage {
  src: string;
  alt: string;
  caption?: string;
}

interface LightboxProps {
  images: LightboxImage[];
  index: number | null;
  onIndexChange: (index: number | null) => void;
}

export function Lightbox({ images, index, onIndexChange }: LightboxProps) {
  const open = index !== null && images[index] !== undefined;

  useEffect(() => {
    if (!open || index === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onIndexChange(null);
      else if (e.key === "ArrowRight") onIndexChange((index + 1) % images.length);
      else if (e.key === "ArrowLeft") onIndexChange((index - 1 + images.length) % images.length);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, index, images.length, onIndexChange]);

  if (!open || index === null || typeof document === "undefined") return null;
  const img = images[index];
  const btn = "absolute rounded-full bg-white/15 p-3 text-xl text-white hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white";

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="画像ビューア" className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90" onClick={() => onIndexChange(null)}>
      <figure className="flex max-h-full max-w-full flex-col items-center p-12" onClick={(e) => e.stopPropagation()}>
        <img src={img.src} alt={img.alt} className="max-h-[75vh] max-w-full rounded object-contain" />
        <figcaption className="mt-3 text-center text-sm text-white/80">
          {img.caption && <span className="mr-2">{img.caption}</span>}
          <span className="tabular-nums text-white/50">
            {index + 1} / {images.length}
          </span>
        </figcaption>
      </figure>
      <button type="button" aria-label="閉じる" onClick={() => onIndexChange(null)} className={[btn, "right-4 top-4"].join(" ")}>✕</button>
      {images.length > 1 && (
        <>
          <button type="button" aria-label="前の画像" onClick={(e) => { e.stopPropagation(); onIndexChange((index - 1 + images.length) % images.length); }} className={[btn, "left-4 top-1/2 -translate-y-1/2"].join(" ")}>‹</button>
          <button type="button" aria-label="次の画像" onClick={(e) => { e.stopPropagation(); onIndexChange((index + 1) % images.length); }} className={[btn, "right-4 top-1/2 -translate-y-1/2"].join(" ")}>›</button>
        </>
      )}
    </div>,
    document.body
  );
}
