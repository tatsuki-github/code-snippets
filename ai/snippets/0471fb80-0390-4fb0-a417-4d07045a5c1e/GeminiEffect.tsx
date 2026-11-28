/**
 * GeminiEffect — スクロール量に合わせて複数の SVG 曲線が描かれていくヒーロー演出
 *
 * 設計参考: Aceternity UI Google Gemini Effect
 * - 縦に長い区画の中で舞台（sticky）を固定し、区画をどこまでスクロールしたか（0〜1）で線の描画量を決める
 * - 線は pathLength=1 と stroke-dashoffset で描く。線ごとに少しずつ遅らせる（lineProgress）
 * - 最寄りのスクロール要素（なければ window）を自動で探し、scroll / resize を rAF で間引いて読む
 * - 曲線は装飾なので aria-hidden。見出しと説明は通常のテキストとして読める
 * - prefers-reduced-motion では最初から全部描いた状態で止める。progress を渡すと外から制御できる
 */

import { ReactNode, useEffect, useRef, useState } from "react";

export interface GeminiEffectProps {
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** 線の色（本数ぶん） */
  colors?: string[];
  /** 舞台の高さ（CSS の長さ） */
  stageHeight?: string;
  /** 線を描き切るまでのスクロール量（CSS の長さ） */
  scrollLength?: string;
  /** 0〜1 を渡すとスクロールではなくこの値で描く */
  progress?: number;
  className?: string;
}

const clamp01 = (n: number) => (n <= 0 ? 0 : n >= 1 ? 1 : n);

/** 区画の上端位置・高さ・表示領域の高さから、スクロールの進み具合（0〜1） */
export function scrollProgress(
  top: number,
  height: number,
  viewport: number,
): number {
  const range = height - viewport;
  if (range <= 0) return top <= 0 ? 1 : 0;
  return clamp01(-top / range);
}

/** 全体の進み具合から i 本目の線の描画量（後ろの線ほど遅れて始まり、最後は全部 1 になる） */
export function lineProgress(
  progress: number,
  index: number,
  count: number,
  stagger = 0.25,
): number {
  if (count <= 1) return clamp01(progress);
  const start = (stagger * index) / (count - 1);
  return clamp01((progress - start) / (1 - stagger));
}

/** i 本目の曲線（viewBox 1440×600）。左から流れ込み中央で束ね、右へ広がる */
export function geminiPath(index: number, count: number): string {
  const t = count <= 1 ? 0.5 : index / (count - 1);
  const y0 = Math.round(120 + t * 360);
  const y1 = Math.round(560 - t * 160);
  const mid = Math.round(300 + (t - 0.5) * 24);
  return `M0 ${y0} C 300 ${y0}, 520 ${mid}, 720 ${mid} S 1140 ${y1}, 1440 ${y1}`;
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

function scrollParent(el: HTMLElement): HTMLElement | null {
  let p = el.parentElement;
  while (p && p !== document.body) {
    const oy = getComputedStyle(p).overflowY;
    if (oy === "auto" || oy === "scroll") return p;
    p = p.parentElement;
  }
  return null;
}

export function GeminiEffect({
  title,
  description,
  children,
  colors = ["#fbbf24", "#f472b6", "#a78bfa", "#60a5fa", "#34d399"],
  stageHeight = "100vh",
  scrollLength = "150vh",
  progress: controlled,
  className = "",
}: GeminiEffectProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(0);
  const reduced = useReducedMotion();
  const listen = controlled === undefined && !reduced;

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !listen) return;
    const root = scrollParent(section);
    const target: HTMLElement | Window = root ?? window;
    let raf = 0;
    const read = () => {
      raf = 0;
      const rect = section.getBoundingClientRect();
      const top = root ? rect.top - root.getBoundingClientRect().top : rect.top;
      const viewport = root ? root.clientHeight : window.innerHeight;
      setScrolled(scrollProgress(top, rect.height, viewport));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    schedule();
    target.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      target.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [listen]);

  const p =
    controlled !== undefined ? clamp01(controlled) : reduced ? 1 : scrolled;
  const count = colors.length;

  return (
    <section
      ref={sectionRef}
      data-motion={reduced ? "reduced" : "full"}
      data-progress={p.toFixed(2)}
      className={["relative", className].join(" ")}
      style={{
        height:
          controlled !== undefined
            ? stageHeight
            : `calc(${stageHeight} + ${scrollLength})`,
      }}
    >
      <div
        className="sticky top-0 flex flex-col items-center justify-start overflow-hidden pt-10"
        style={{ height: stageHeight }}
      >
        {title && (
          <h2 className="relative z-10 px-4 text-center text-2xl font-bold text-slate-900 md:text-4xl">
            {title}
          </h2>
        )}
        {description && (
          <p className="relative z-10 mt-3 max-w-lg px-4 text-center text-sm text-slate-600">
            {description}
          </p>
        )}
        {children && <div className="relative z-10 mt-4">{children}</div>}
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 1440 600"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-3/5 w-full"
          fill="none"
        >
          {colors.map((c, i) => {
            const d = geminiPath(i, count);
            const offset = 1 - lineProgress(p, i, count);
            return (
              <g key={`${i}-${c}`}>
                <path
                  d={d}
                  pathLength={1}
                  stroke={c}
                  strokeOpacity={0.25}
                  strokeWidth={2}
                />
                <path
                  d={d}
                  pathLength={1}
                  stroke={c}
                  strokeWidth={2.5}
                  strokeLinecap={offset < 0.999 ? "round" : "butt"}
                  strokeDasharray="1 1"
                  strokeDashoffset={offset}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
