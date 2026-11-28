/**
 * FlickeringGrid — canvas に敷いた小さな升目がちらちら明滅する背景と、点がゆっくり光っては消える背景
 *
 * 設計参考: Magic UI Flickering Grid, Aceternity Dotted Glow Background
 * - 1 枚の canvas に描くので升目が何千個でも DOM は増えない。devicePixelRatio に合わせて解像度を上げ、ResizeObserver で追従する
 * - 描画は requestAnimationFrame の中で始め、画面外（IntersectionObserver）・タブ非表示（document.hidden）では止める
 * - prefers-reduced-motion では 1 フレームだけ描いて止める（模様は残し、動きだけなくす）
 * - 色は globalAlpha で濃淡を付けるので、color には CSS の色をそのまま渡せる
 * - 装飾なので aria-hidden・pointer-events-none。子要素ありなら背景として重ねる
 */

import {
  CSSProperties,
  ReactNode,
  RefObject,
  useEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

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

type Frame = { width: number; height: number; time: number; dt: number };

/** canvas のアニメーションループ（rAF で開始・解放、DPR・リサイズ・画面外・非表示・reduced-motion に対応） */
function useCanvasLoop(
  ref: RefObject<HTMLCanvasElement | null>,
  draw: (ctx: CanvasRenderingContext2D, f: Frame) => void,
  onResize?: (w: number, h: number) => void,
) {
  const drawRef = useRef(draw);
  const resizeRef = useRef(onResize);
  drawRef.current = draw;
  resizeRef.current = onResize;
  useEffect(() => {
    const canvas = ref.current;
    if (
      !canvas ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    )
      return;
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ctx: CanvasRenderingContext2D | null = null;
    let id = 0;
    let disposed = false;
    let inView = true;
    let last = 0;
    let time = 0;
    let width = 0;
    let height = 0;
    const size = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = r.width;
      height = r.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      resizeRef.current?.(width, height);
    };
    const paint = (dt: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      drawRef.current(ctx, { width, height, time, dt });
    };
    const running = () => !reduce && inView && !document.hidden;
    const frame = (now: number) => {
      id = 0;
      if (disposed) return;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      time += dt;
      paint(dt);
      if (running()) id = window.requestAnimationFrame(frame);
    };
    const start = () => {
      if (!id && !disposed && ctx && running()) {
        last = 0;
        id = window.requestAnimationFrame(frame);
      }
    };
    const stop = () => {
      if (id) window.cancelAnimationFrame(id);
      id = 0;
    };
    // getContext は rAF の中で呼ぶ（jsdom などで即アンマウントされても呼ばれない）
    id = window.requestAnimationFrame(() => {
      id = 0;
      if (disposed) return;
      try {
        ctx = canvas.getContext("2d");
      } catch {
        ctx = null;
      }
      if (!ctx) return;
      size();
      paint(0);
      start();
    });
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (!ctx) return;
            size();
            if (!running()) paint(0);
          })
        : null;
    ro?.observe(canvas);
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver((entries) => {
            inView = entries.some((e) => e.isIntersecting);
            if (inView) start();
            else stop();
          })
        : null;
    io?.observe(canvas);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      stop();
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ref]);
}

function Shell({
  children,
  className,
  style,
  reduced,
  canvasRef,
}: {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  reduced: boolean;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const canvas = (
    <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
  );
  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={reduced ? "reduce" : "full"}
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={style}
      >
        {canvas}
      </div>
    );
  }
  return (
    <div
      data-motion={reduced ? "reduce" : "full"}
      className={cx("relative overflow-hidden", className)}
      style={style}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {canvas}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

/** 幅・高さに収まる升目の列数・行数（升目 size と隙間 gap） */
export function cellCount(
  width: number,
  height: number,
  size: number,
  gap: number,
) {
  const step = Math.max(1, size + gap);
  return {
    cols: Math.max(0, Math.floor((width + gap) / step)),
    rows: Math.max(0, Math.floor((height + gap) / step)),
  };
}

/** 1 フレームで升目の明るさを変える確率（flickerChance は 1 秒あたり） */
export const flickerProbability = (flickerChance: number, dt: number) =>
  Math.min(1, Math.max(0, flickerChance * dt));

/** 点の明るさ（0〜1）。sin で min〜max を往復する */
export const glowLevel = (
  time: number,
  speed: number,
  phase: number,
  min = 0.15,
  max = 1,
) => min + (max - min) * (0.5 + 0.5 * Math.sin(time * speed + phase));

export interface FlickeringGridProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  squareSize?: number;
  gridGap?: number;
  /** 1 秒あたりに升目が明るさを変える確率 */
  flickerChance?: number;
  color?: string;
  maxOpacity?: number;
}

export function FlickeringGrid({
  children,
  className,
  style,
  squareSize = 4,
  gridGap = 6,
  flickerChance = 0.3,
  color = "rgb(99 102 241)",
  maxOpacity = 0.3,
}: FlickeringGridProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const grid = useRef({ cols: 0, rows: 0, alpha: new Float32Array(0) });
  useCanvasLoop(
    ref,
    (ctx, { dt }) => {
      const g = grid.current;
      const p = flickerProbability(flickerChance, dt);
      ctx.fillStyle = color;
      const step = squareSize + gridGap;
      for (let i = 0; i < g.alpha.length; i++) {
        if (p > 0 && Math.random() < p) g.alpha[i] = Math.random() * maxOpacity;
        ctx.globalAlpha = g.alpha[i];
        ctx.fillRect(
          (i % g.cols) * step,
          Math.floor(i / g.cols) * step,
          squareSize,
          squareSize,
        );
      }
      ctx.globalAlpha = 1;
    },
    (w, h) => {
      const { cols, rows } = cellCount(w, h, squareSize, gridGap);
      const alpha = new Float32Array(cols * rows);
      for (let i = 0; i < alpha.length; i++)
        alpha[i] = Math.random() * maxOpacity;
      grid.current = { cols, rows, alpha };
    },
  );
  return (
    <Shell
      canvasRef={ref}
      reduced={reduced}
      className={className}
      style={style}
    >
      {children}
    </Shell>
  );
}

export interface DottedGlowBackgroundProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 点の間隔（px） */
  gap?: number;
  radius?: number;
  color?: string;
  /** 明るいときのにじみの色 */
  glowColor?: string;
  /** 明滅の速さ（倍率） */
  speed?: number;
  minOpacity?: number;
  maxOpacity?: number;
}

export function DottedGlowBackground({
  children,
  className,
  style,
  gap = 14,
  radius = 1.4,
  color = "rgb(148 163 184)",
  glowColor = "rgb(56 189 248)",
  speed = 1,
  minOpacity = 0.15,
  maxOpacity = 0.9,
}: DottedGlowBackgroundProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const dots = useRef<{ x: number; y: number; phase: number; rate: number }[]>(
    [],
  );
  useCanvasLoop(
    ref,
    (ctx, { time }) => {
      for (const d of dots.current) {
        const level = glowLevel(
          time,
          d.rate * speed,
          d.phase,
          minOpacity,
          maxOpacity,
        );
        const bright = level > maxOpacity * 0.8;
        ctx.globalAlpha = level;
        ctx.fillStyle = bright ? glowColor : color;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = bright ? 8 : 0;
        ctx.beginPath();
        ctx.arc(d.x, d.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    },
    (w, h) => {
      const list: { x: number; y: number; phase: number; rate: number }[] = [];
      for (let y = gap / 2; y < h; y += gap)
        for (let x = gap / 2; x < w; x += gap)
          list.push({
            x,
            y,
            phase: Math.random() * Math.PI * 2,
            rate: 0.4 + Math.random() * 1.2,
          });
      dots.current = list;
    },
  );
  return (
    <Shell
      canvasRef={ref}
      reduced={reduced}
      className={className}
      style={style}
    >
      {children}
    </Shell>
  );
}
