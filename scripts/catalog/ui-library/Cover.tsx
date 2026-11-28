/**
 * Cover — 文字やボタンを枠で囲み、ホバーで光の筋が走って星が飛び散る強調表示
 *
 * 設計参考: Aceternity UI Cover
 * - 子要素（見出しの一語・ボタンなど）をそのまま包む。ホバー・フォーカスで枠の中に光の筋（beams）と星（stars）を出す
 * - 星と筋の位置はシード付き乱数（mulberry32）で決める。サーバー描画とブラウザ描画で同じ値になる
 * - アニメーションは部品内の @keyframes（cover- 接頭辞）。装飾はすべて aria-hidden で読み上げない
 * - prefers-reduced-motion では筋・星・揺れを止め、枠と背景色の変化だけにする
 */

import { CSSProperties, ReactNode, useEffect, useMemo, useState } from "react";

export interface CoverProps {
  children: ReactNode;
  /** 光の筋の本数 */
  beams?: number;
  /** 星の数 */
  stars?: number;
  /** 光の色 */
  color?: string;
  /** 乱数のシード（同じ値なら同じ配置） */
  seed?: number;
  /** 指定すると外から点灯を制御する */
  active?: boolean;
  className?: string;
}

/** シード付きの擬似乱数（0〜1） */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CoverStar {
  /** 枠内の位置（%） */
  x: number;
  y: number;
  /** 大きさ（px） */
  size: number;
  /** 飛ぶ距離（px） */
  dx: number;
  dy: number;
  delay: number;
  duration: number;
}

export interface CoverBeam {
  /** 縦位置（%） */
  y: number;
  /** 長さ（枠幅に対する %） */
  length: number;
  delay: number;
  duration: number;
}

/** 星を中心から外向きに飛ぶよう配置する */
export function makeStars(count: number, seed = 1): CoverStar[] {
  const rand = mulberry32(seed);
  return Array.from({ length: Math.max(0, count) }, () => {
    const x = 10 + rand() * 80;
    const y = 10 + rand() * 80;
    const angle = Math.atan2(y - 50, x - 50) + (rand() - 0.5) * 0.6;
    const dist = 16 + rand() * 28;
    return {
      x,
      y,
      size: 1 + Math.round(rand() * 2),
      dx: Math.round(Math.cos(angle) * dist),
      dy: Math.round(Math.sin(angle) * dist),
      delay: Math.round(rand() * 1200),
      duration: 900 + Math.round(rand() * 900),
    };
  });
}

/** 光の筋を縦に散らして配置する */
export function makeBeams(count: number, seed = 1): CoverBeam[] {
  const rand = mulberry32(seed * 7 + 3);
  return Array.from({ length: Math.max(0, count) }, (_, i) => ({
    y: Math.round(((i + 0.5) / Math.max(1, count)) * 100 + (rand() - 0.5) * 10),
    length: 25 + Math.round(rand() * 35),
    delay: Math.round(rand() * 900),
    duration: 700 + Math.round(rand() * 700),
  }));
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
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  return reduced;
}

const CSS =
  "@keyframes cover-beam{from{transform:translateX(-110%)}to{transform:translateX(260%)}}" +
  "@keyframes cover-star{0%{opacity:0;transform:translate(0,0) scale(.6)}25%{opacity:1}100%{opacity:0;transform:translate(var(--cover-dx),var(--cover-dy)) scale(1)}}" +
  "@keyframes cover-shake{0%,100%{transform:translate(0,0)}25%{transform:translate(-.5px,.4px)}50%{transform:translate(.4px,-.4px)}75%{transform:translate(-.3px,-.3px)}}" +
  "@media (prefers-reduced-motion: reduce){[data-cover-anim]{animation:none!important;display:none}}";

export function Cover({
  children,
  beams = 6,
  stars = 24,
  color = "#38bdf8",
  seed = 1,
  active,
  className = "",
}: CoverProps) {
  const [hovered, setHovered] = useState(false);
  const reduced = useReducedMotion();
  const on = active ?? hovered;
  const starList = useMemo(() => makeStars(stars, seed), [stars, seed]);
  const beamList = useMemo(() => makeBeams(beams, seed), [beams, seed]);
  const moving = on && !reduced;

  return (
    <span
      data-motion={reduced ? "reduced" : "full"}
      data-active={on || undefined}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setHovered(false);
      }}
      className={[
        "relative inline-block rounded-md px-2 py-1 transition-colors duration-200",
        className,
      ].join(" ")}
      style={{
        backgroundColor: on ? "rgba(15,23,42,0.92)" : "rgba(148,163,184,0.12)",
      }}
    >
      <style>{CSS}</style>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-md"
      >
        {moving &&
          beamList.map((b, i) => (
            <span
              key={`b${i}`}
              data-cover-anim=""
              className="absolute left-0 h-px"
              style={{
                top: `${b.y}%`,
                width: `${b.length}%`,
                background: `linear-gradient(90deg, transparent, ${color}, transparent)`,
                animation: `cover-beam ${b.duration}ms linear ${b.delay}ms infinite`,
              }}
            />
          ))}
        {moving &&
          starList.map((s, i) => (
            <span
              key={`s${i}`}
              data-cover-anim=""
              className="absolute rounded-full bg-white"
              style={
                {
                  left: `${s.x}%`,
                  top: `${s.y}%`,
                  width: s.size,
                  height: s.size,
                  opacity: 0,
                  "--cover-dx": `${s.dx}px`,
                  "--cover-dy": `${s.dy}px`,
                  animation: `cover-star ${s.duration}ms ease-out ${s.delay}ms infinite`,
                } as CSSProperties
              }
            />
          ))}
      </span>
      {(
        [
          "left-0 top-0",
          "right-0 top-0",
          "bottom-0 left-0",
          "bottom-0 right-0",
        ] as const
      ).map((pos) => (
        <span
          key={pos}
          aria-hidden="true"
          className={`pointer-events-none absolute ${pos} h-1.5 w-1.5 transition-colors`}
          style={{ backgroundColor: on ? color : "rgba(100,116,139,0.6)" }}
        />
      ))}
      <span
        className="relative inline-block transition-colors"
        style={{
          color: on ? "#fff" : undefined,
          animation: moving ? "cover-shake 120ms linear infinite" : undefined,
        }}
      >
        {children}
      </span>
    </span>
  );
}
