import { useRef } from "react";
import {
  HeroParallax,
  ParallaxGridScroll,
  ParallaxHeroImages,
  type ParallaxItem,
} from "./HeroParallax";

const palette = [
  ["#0ea5e9", "#6366f1"],
  ["#f59e0b", "#ef4444"],
  ["#10b981", "#0ea5e9"],
  ["#a855f7", "#ec4899"],
  ["#64748b", "#0f172a"],
  ["#f97316", "#facc15"],
];

const thumb = (i: number, label: string) => {
  const [a, b] = palette[i % palette.length];
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/><text x="20" y="180" font-family="sans-serif" font-size="22" font-weight="700" fill="#fff">${label}</text></svg>`,
    )
  );
};

const items: ParallaxItem[] = Array.from({ length: 12 }, (_, i) => ({
  title: `作品 ${i + 1}`,
  href: `#work-${i + 1}`,
  image: thumb(i, `Work ${i + 1}`),
}));

export default function Demo() {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div className="space-y-8">
      <div
        ref={box}
        className="h-[26rem] overflow-y-auto rounded-xl border border-slate-200 bg-slate-950"
      >
        <HeroParallax
          scrollContainer={box}
          items={items}
          header={
            <>
              <h3 className="text-3xl font-bold text-white">制作実績</h3>
              <p className="mt-2 max-w-md text-slate-300">
                スクロールすると、作品の列が起き上がりながら流れ込みます。
              </p>
            </>
          }
        />
        <ParallaxGridScroll scrollContainer={box} items={items.slice(0, 8)} />
        <div className="h-40" />
      </div>
      <ParallaxHeroImages
        className="h-72 rounded-xl bg-gradient-to-b from-sky-50 to-white"
        layers={[
          { content: thumb(0, "背景"), depth: 0.2, x: 5, y: 10, width: 160 },
          { content: thumb(3, "中景"), depth: 0.5, x: 65, y: 20, width: 150 },
          { content: thumb(1, "前景"), depth: 1, x: 40, y: 55, width: 130 },
        ]}
      >
        <div className="flex h-72 items-center justify-center">
          <p className="rounded-full bg-white/80 px-4 py-2 text-sm font-semibold text-slate-800 shadow">
            マウスを動かすと奥行きが出ます
          </p>
        </div>
      </ParallaxHeroImages>
    </div>
  );
}
