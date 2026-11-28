/**
 * HeroParallax — スクロールやマウスで画像に奥行きを付けるヒーロー演出 3 種
 *
 * 設計参考: Aceternity Hero Parallax, Aceternity Parallax Grid Scroll, Aceternity Parallax Hero Images
 * - HeroParallax: スクロールに応じて、斜めに傾いた画像の列が起き上がりながら左右に流れ込む（parallaxTransforms）
 * - ParallaxGridScroll: 画像を列に分け（splitColumns）、隣り合う列を逆方向に動かす
 * - ParallaxHeroImages: マウス位置（中心からのずれ -1〜1）に応じて、奥行き depth ごとに画像をずらす（parallaxOffset）
 * - scroll は passive リスナー＋rAF、mousemove も rAF で間引く。scrollContainer を渡すとその要素の中のスクロールを見る
 * - 画像は装飾なら alt=""、リンクを持つカードは見出し付きのリンクにする。reduced-motion ではすべて静止
 */

import { ReactNode, useEffect, useRef, useState } from "react";

type ScrollRoot = { current: HTMLElement | null };

export interface ParallaxItem {
  title: string;
  href?: string;
  /** 画像 URL（data URI 可） */
  image: string;
}

/** HeroParallax の見た目（p = 0〜1 のスクロール割合） */
export function parallaxTransforms(p: number) {
  const k = Math.min(1, Math.max(0, p));
  const settle = Math.min(1, k / 0.35); // 最初の 35% で起き上がる
  const r = (n: number) => Math.round(n * 100) / 100 || 0;
  return {
    rotateX: r(15 * (1 - settle)),
    rotateZ: r(18 * (1 - settle)),
    translateY: r(-260 * (1 - settle)),
    opacity: r(0.25 + 0.75 * settle),
    rowShift: r(k * 320),
  };
}

/** items を n 列に順番に配る */
export function splitColumns<T>(items: T[], n: number): T[][] {
  const cols: T[][] = Array.from({ length: Math.max(1, n) }, () => []);
  items.forEach((it, i) => cols[i % cols.length].push(it));
  return cols;
}

/** 中心からのずれ (nx, ny ∈ -1〜1) と奥行き depth に対する移動量(px) */
export function parallaxOffset(
  nx: number,
  ny: number,
  depth: number,
  strength = 24,
) {
  return {
    x: Math.round(-nx * depth * strength * 10) / 10 || 0,
    y: Math.round(-ny * depth * strength * 10) / 10 || 0,
  };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** 要素がスクロール領域を通過する割合（上端が画面下にあるとき 0、下端が画面上に出たとき 1） */
function usePassProgress(
  ref: { current: HTMLElement | null },
  root: ScrollRoot | undefined,
) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const box = root?.current ?? null;
    const src: HTMLElement | Window = box ?? window;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const top = box ? r.top - box.getBoundingClientRect().top : r.top;
      const vh = box ? box.clientHeight : window.innerHeight;
      const total = r.height + vh;
      setP(total > 0 ? Math.min(1, Math.max(0, (vh - top) / total)) : 0);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    src.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      src.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, root]);
  return p;
}

const Card = ({
  item,
  className = "",
}: {
  item: ParallaxItem;
  className?: string;
}) => {
  const inner = (
    <>
      <img
        src={item.image}
        alt=""
        className="h-full w-full object-cover transition duration-300 group-hover:scale-105 motion-reduce:transition-none"
      />
      <span
        className="absolute inset-0 bg-black/0 transition group-hover:bg-black/40 motion-reduce:transition-none"
        aria-hidden="true"
      />
      <span className="absolute bottom-3 left-3 text-sm font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none">
        {item.title}
      </span>
    </>
  );
  const cls = [
    "group relative block shrink-0 overflow-hidden rounded-xl bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
    className,
  ].join(" ");
  return item.href ? (
    <a href={item.href} aria-label={item.title} className={cls}>
      {inner}
    </a>
  ) : (
    <div role="img" aria-label={item.title} className={cls}>
      {inner}
    </div>
  );
};

interface HeroParallaxProps {
  header?: ReactNode;
  items: ParallaxItem[];
  scrollContainer?: ScrollRoot;
  className?: string;
}

export function HeroParallax({
  header,
  items,
  scrollContainer,
  className = "",
}: HeroParallaxProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const raw = usePassProgress(ref, scrollContainer);
  const t = parallaxTransforms(reduced ? 0.35 : raw);
  const per = Math.ceil(items.length / 3);
  const rows = [
    items.slice(0, per),
    items.slice(per, per * 2),
    items.slice(per * 2),
  ];
  const shift = reduced ? 0 : t.rowShift;

  return (
    <section
      ref={ref}
      className={["relative overflow-hidden py-16", className].join(" ")}
      style={{ perspective: 1000 }}
    >
      {header && (
        <div className="relative z-10 mx-auto mb-12 max-w-4xl px-6">
          {header}
        </div>
      )}
      <div
        style={{
          transform: `rotateX(${t.rotateX}deg) rotateZ(${t.rotateZ}deg) translateY(${t.translateY}px)`,
          opacity: t.opacity,
          transformStyle: "preserve-3d",
        }}
      >
        {rows.map((row, ri) => (
          <ul
            key={ri}
            className={[
              "mb-6 flex gap-6",
              ri === 1 ? "" : "flex-row-reverse",
            ].join(" ")}
            style={{ transform: `translateX(${ri === 1 ? -shift : shift}px)` }}
          >
            {row.map((it) => (
              <li key={it.title}>
                <Card item={it} className="h-40 w-64" />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}

interface ParallaxGridScrollProps {
  items: ParallaxItem[];
  columns?: 2 | 3;
  /** 動く量(px) */
  distance?: number;
  scrollContainer?: ScrollRoot;
  className?: string;
}

export function ParallaxGridScroll({
  items,
  columns = 2,
  distance = 160,
  scrollContainer,
  className = "",
}: ParallaxGridScrollProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const p = usePassProgress(ref, scrollContainer);
  const cols = splitColumns(items, columns);
  return (
    <section
      ref={ref}
      className={["overflow-hidden px-4 py-10", className].join(" ")}
    >
      <div
        className="mx-auto grid max-w-3xl gap-4"
        style={{
          gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`,
        }}
      >
        {cols.map((col, ci) => {
          const dir = ci % 2 === 0 ? -1 : 1;
          const y = reduced ? 0 : dir * (p - 0.5) * distance;
          return (
            <ul
              key={ci}
              className="flex flex-col gap-4"
              style={{ transform: `translateY(${Math.round(y)}px)` }}
            >
              {col.map((it) => (
                <li key={it.title}>
                  <Card item={it} className="aspect-[4/5] w-full" />
                </li>
              ))}
            </ul>
          );
        })}
      </div>
    </section>
  );
}

export interface ParallaxLayer {
  /** 画像 URL か要素 */
  content: ReactNode | string;
  alt?: string;
  /** 0（動かない）〜 1（よく動く） */
  depth: number;
  /** 置き場所（親に対する % の left / top） */
  x: number;
  y: number;
  width: number;
}

interface ParallaxHeroImagesProps {
  layers: ParallaxLayer[];
  children?: ReactNode;
  strength?: number;
  className?: string;
}

export function ParallaxHeroImages({
  layers,
  children,
  strength = 28,
  className = "",
}: ParallaxHeroImagesProps) {
  const reduced = useReducedMotion();
  const [n, setN] = useState({ x: 0, y: 0 });
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <section
      className={["relative overflow-hidden", className].join(" ")}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        const x = r.width ? ((e.clientX - r.left) / r.width) * 2 - 1 : 0;
        const y = r.height ? ((e.clientY - r.top) / r.height) * 2 - 1 : 0;
        cancelAnimationFrame(raf.current);
        raf.current = requestAnimationFrame(() => setN({ x, y }));
      }}
      onPointerLeave={() => setN({ x: 0, y: 0 })}
    >
      {layers.map((l, i) => {
        const o = parallaxOffset(n.x, n.y, l.depth, strength);
        return (
          <div
            key={i}
            aria-hidden={
              typeof l.content === "string" && !l.alt ? true : undefined
            }
            className="absolute"
            style={{
              left: `${l.x}%`,
              top: `${l.y}%`,
              width: l.width,
              transform: `translate(${o.x}px, ${o.y}px)`,
              transition: reduced ? undefined : "transform 200ms ease-out",
              zIndex: Math.round(l.depth * 10),
            }}
          >
            {typeof l.content === "string" ? (
              <img
                src={l.content}
                alt={l.alt ?? ""}
                className="w-full rounded-xl shadow-xl"
              />
            ) : (
              l.content
            )}
          </div>
        );
      })}
      <div className="relative z-20">{children}</div>
    </section>
  );
}
