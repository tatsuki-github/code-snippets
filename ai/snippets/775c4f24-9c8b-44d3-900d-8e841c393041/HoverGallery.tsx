/**
 * HoverGallery — 横方向のホバー位置で画像が切り替わる商品画像（下に何枚目かのインジケーター）
 *
 * 設計参考: daisyUI Hover Gallery
 * - 画像の幅を枚数で等分し、カーソルのある区間の画像を出す（純粋関数 indexFromPosition）。離れると 1 枚目に戻る
 * - インジケーターは本物の <button>（aria-current）で、押す・フォーカスでもその画像に切り替わる（タッチ・キーボード向け）
 * - 画像の上で ← → キー（Home / End）でも切り替えられる。切り替えた画像の alt を aria-live で伝える
 * - 画像は全部重ねて描き、今の 1 枚以外は不透明度 0 と aria-hidden。prefers-reduced-motion ではフェードを切る
 */

import { KeyboardEvent, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 要素内の x 座標（0〜width）から、count 等分した何番目の区間か */
export function indexFromPosition(
  x: number,
  width: number,
  count: number,
): number {
  if (count <= 0 || width <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.floor((x / width) * count)));
}

export interface HoverGalleryImage {
  src: string;
  alt: string;
}

export interface HoverGalleryProps {
  images: HoverGalleryImage[];
  className?: string;
  "aria-label"?: string;
  /** カーソルが離れたら 1 枚目に戻す */
  resetOnLeave?: boolean;
}

export function HoverGallery({
  images,
  className,
  "aria-label": ariaLabel = "商品画像",
  resetOnLeave = true,
}: HoverGalleryProps) {
  const [index, setIndex] = useState(0);
  const n = images.length;
  if (!n) return null;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const next =
      e.key === "ArrowRight"
        ? index + 1
        : e.key === "ArrowLeft"
          ? index - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? n - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    setIndex(Math.max(0, Math.min(n - 1, next)));
  };
  return (
    <div
      className={cx("w-72", className)}
      role="group"
      aria-roledescription="画像ギャラリー"
      aria-label={ariaLabel}
    >
      <div
        tabIndex={0}
        aria-label={`${ariaLabel}（← → キーで切り替え）`}
        className="relative aspect-square overflow-hidden rounded-xl bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setIndex(indexFromPosition(e.clientX - r.left, r.width, n));
        }}
        onPointerLeave={(e) => {
          if (resetOnLeave && e.pointerType !== "touch") setIndex(0);
        }}
        onKeyDown={onKey}
      >
        {images.map((img, i) => (
          <img
            key={`${img.src}-${i}`}
            src={img.src}
            alt={i === index ? img.alt : ""}
            aria-hidden={i === index ? undefined : true}
            draggable={false}
            className={cx(
              "absolute inset-0 h-full w-full object-cover transition-opacity duration-200 motion-reduce:transition-none",
              i === index ? "opacity-100" : "opacity-0",
            )}
          />
        ))}
      </div>
      <div
        className="mt-2 flex gap-1.5"
        aria-label="画像の切り替え"
        role="group"
      >
        {images.map((img, i) => (
          <button
            key={`${img.src}-${i}`}
            type="button"
            aria-label={`${i + 1} 枚目: ${img.alt}`}
            aria-current={i === index ? "true" : undefined}
            onClick={() => setIndex(i)}
            onFocus={() => setIndex(i)}
            onPointerEnter={() => setIndex(i)}
            className="flex h-6 flex-1 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <span
              aria-hidden="true"
              className={cx(
                "block h-1 w-full rounded-full transition-colors motion-reduce:transition-none",
                i === index ? "bg-slate-800" : "bg-slate-300",
              )}
            />
          </button>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">
        {index + 1} / {n}：{images[index].alt}
      </p>
    </div>
  );
}
