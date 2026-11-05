/**
 * Carousel — スワイプ・ボタン・ドットで切り替えるカルーセル
 *
 * 設計参考: shadcn/ui Carousel, Vuetify v-carousel
 * - CSS scroll-snap を使い、ネイティブのスワイプ／トラックパッド操作に対応
 * - 現在位置は IntersectionObserver で同期。aria-roledescription="carousel"
 */

import { Children, ReactNode, useEffect, useRef, useState } from "react";

interface CarouselProps {
  children: ReactNode;
  label?: string;
  showDots?: boolean;
  loop?: boolean;
  className?: string;
}

export function Carousel({ children: rawChildren, label = "カルーセル", showDots = true, loop = false, className = "" }: CarouselProps) {
  const children = Children.toArray(rawChildren);
  const trackRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [index, setIndex] = useState(0);
  const count = children.length;

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio >= 0.6) setIndex(slideRefs.current.indexOf(e.target as HTMLDivElement));
        }
      },
      { root: track, threshold: [0.6] }
    );
    slideRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [count]);

  function go(next: number) {
    const target = loop ? (next + count) % count : Math.min(count - 1, Math.max(0, next));
    slideRefs.current[target]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }

  const arrow = "absolute top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-slate-700 shadow hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-30";

  return (
    <section aria-roledescription="carousel" aria-label={label} className={["relative", className].join(" ")}>
      <div
        ref={trackRef}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(index + 1);
          if (e.key === "ArrowLeft") go(index - 1);
        }}
        className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth rounded-xl [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children.map((child, i) => (
          <div
            key={i}
            ref={(el) => {
              slideRefs.current[i] = el;
            }}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} / ${count}`}
            className="w-full shrink-0 snap-start"
          >
            {child}
          </div>
        ))}
      </div>
      <button type="button" aria-label="前へ" disabled={!loop && index === 0} onClick={() => go(index - 1)} className={[arrow, "left-2"].join(" ")}>‹</button>
      <button type="button" aria-label="次へ" disabled={!loop && index === count - 1} onClick={() => go(index + 1)} className={[arrow, "right-2"].join(" ")}>›</button>
      {showDots && (
        <div className="mt-3 flex justify-center gap-2">
          {children.map((_, i) => (
            <button key={i} type="button" aria-label={`${i + 1}枚目へ`} aria-current={i === index} onClick={() => go(i)} className={["h-2 rounded-full transition-all", i === index ? "w-6 bg-blue-600" : "w-2 bg-slate-300 hover:bg-slate-400"].join(" ")} />
          ))}
        </div>
      )}
    </section>
  );
}
