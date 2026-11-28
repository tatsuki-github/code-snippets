/**
 * CanvasRevealEffect — ホバーでドットの行列が中心から広がって色が付くカード背景
 *
 * 設計参考: Aceternity UI Canvas Reveal Effect
 * - canvas にドットを格子状に並べ、中心からの距離に比例した遅れで 1 粒ずつ浮かび上がらせる（revealDelay）
 * - 表示中は粒ごとに明るさが揺らぐ。離れると外側から速めに消える。止まったら rAF も止める
 * - 描画の開始は requestAnimationFrame の中（jsdom / SSR 安全）。devicePixelRatio とリサイズに追従する
 * - canvas は装飾なので aria-hidden。prefers-reduced-motion では揺らぎなしで即座に全面表示する
 * - revealed を渡すと外から開閉を制御できる（未指定ならホバー・フォーカスで開く）
 */

import { ReactNode, useEffect, useRef, useState } from "react";

export interface CanvasRevealEffectProps {
  children?: ReactNode;
  /** ドットの色（順に割り当てる） */
  colors?: string[];
  /** ドット 1 粒の大きさ（px） */
  dotSize?: number;
  /** ドット同士の間隔（px） */
  gap?: number;
  /** 中心から 1 マス離れるごとの遅れ（ms） */
  msPerCell?: number;
  /** 指定すると外から開閉を制御する */
  revealed?: boolean;
  /** 背景色 */
  background?: string;
  className?: string;
}

/** 中心からの距離に比例した表示開始の遅れ（ms） */
export function revealDelay(
  col: number,
  row: number,
  cols: number,
  rows: number,
  msPerCell = 30,
): number {
  const cx = (cols - 1) / 2;
  const cy = (rows - 1) / 2;
  return Math.hypot(col - cx, row - cy) * msPerCell;
}

/** 経過時間と遅れから 0〜1 の不透明度（fade ms かけて立ち上がる） */
export function dotOpacity(elapsed: number, delay: number, fade = 300): number {
  if (elapsed <= delay) return 0;
  return fade <= 0 ? 1 : Math.min(1, (elapsed - delay) / fade);
}

/** 整数から 0〜1 の擬似乱数（同じ入力なら同じ値） */
export function hash01(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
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

const FADE = 300;

export function CanvasRevealEffect({
  children,
  colors = ["#22d3ee", "#a78bfa", "#f472b6"],
  dotSize = 3,
  gap = 4,
  msPerCell = 30,
  revealed,
  background = "#0f172a",
  className = "",
}: CanvasRevealEffectProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hovered, setHovered] = useState(false);
  const reduced = useReducedMotion();
  const active = revealed ?? hovered;
  const activeRef = useRef(active);
  const reducedRef = useRef(reduced);
  const wakeRef = useRef<(() => void) | null>(null);
  const colorsRef = useRef(colors);
  colorsRef.current = colors;
  const colorKey = colors.join(",");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    let raf = 0;
    let last = 0;
    let elapsed = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let sized = false;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      sized = true;
    };

    const frame = (now: number) => {
      raf = 0;
      if (!ctx) {
        try {
          ctx = canvas.getContext("2d");
        } catch {
          ctx = null;
        }
        if (!ctx) return;
      }
      if (!sized) resize();
      const step = dotSize + gap;
      const cols = Math.max(1, Math.floor(width / step));
      const rows = Math.max(1, Math.floor(height / step));
      const maxElapsed = revealDelay(0, 0, cols, rows, msPerCell) + FADE;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      const on = activeRef.current;
      const still = reducedRef.current;
      elapsed = still
        ? on
          ? maxElapsed
          : 0
        : Math.max(0, Math.min(maxElapsed, elapsed + (on ? dt : -dt * 2)));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const ox = (width - cols * step + gap) / 2;
      const oy = (height - rows * step + gap) / 2;
      const tick = Math.floor(now / 160);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          // 経過時間が戻ると、遅れの大きい外側のドットから消える
          const base = dotOpacity(
            elapsed,
            revealDelay(c, r, cols, rows, msPerCell),
            FADE,
          );
          if (base <= 0) continue;
          const flicker = still
            ? 0.35 + 0.65 * hash01(i)
            : 0.25 + 0.75 * hash01(i * 31 + tick);
          ctx.globalAlpha = base * flicker;
          const palette = colorsRef.current;
          ctx.fillStyle =
            palette[
              Math.floor(hash01(i + 7) * palette.length) % palette.length
            ] ?? "#fff";
          ctx.fillRect(ox + c * step, oy + r * step, dotSize, dotSize);
        }
      }
      ctx.globalAlpha = 1;
      const settled = still || (!on && elapsed === 0);
      if (settled) {
        last = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    wakeRef.current = wake;
    if (activeRef.current) wake();

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        sized = false;
        wake();
      });
      ro.observe(canvas);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      wakeRef.current = null;
    };
  }, [dotSize, gap, msPerCell]);

  useEffect(() => {
    wakeRef.current?.();
  }, [colorKey]);

  useEffect(() => {
    activeRef.current = active;
    reducedRef.current = reduced;
    wakeRef.current?.();
  }, [active, reduced]);

  return (
    <div
      data-motion={reduced ? "reduced" : "full"}
      data-revealed={active || undefined}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setHovered(false);
      }}
      className={[
        "relative isolate overflow-hidden rounded-2xl",
        className,
      ].join(" ")}
      style={{ background }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background: `radial-gradient(circle at center, transparent 40%, ${background} 100%)`,
        }}
      />
      {children}
    </div>
  );
}
