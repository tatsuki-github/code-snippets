/**
 * WavyBackground — canvas に描く背景（ゆらゆら重なる波と、中心のまわりを渦巻いて流れる粒子）
 *
 * 設計参考: Aceternity Wavy Background, Aceternity Vortex Background
 * - 波・渦の揺らぎには自前の簡易 3 次元バリューノイズ（noise3）を使う（外部のノイズライブラリに頼らない）
 * - WavyBackground は波ごとに色を変え、canvas 要素に CSS の blur をかけてにじませる。速さは slow / fast か数値
 * - Vortex は中心まわりの回転（swirlAngle）にノイズを足した向きへ粒子を流し、短い軌跡を描く。寿命が来たら別の場所に生まれ直す
 * - canvas は rAF の中で描き始め、画面外・タブ非表示では止め、devicePixelRatio と ResizeObserver に追従する。reduced-motion では止めた 1 枚だけ描く
 * - 装飾なので aria-hidden・pointer-events-none。子要素ありなら中身を上に重ねる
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

/** 整数格子点のハッシュ（0〜1） */
function hash3(x: number, y: number, z: number) {
  let h =
    (Math.imul(x | 0, 374761393) +
      Math.imul(y | 0, 668265263) +
      Math.imul(z | 0, 2147483647)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const fade = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 簡易 3 次元バリューノイズ。-1〜1 を返す（z を時間に使うと滑らかに変化する） */
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const w = fade(z - zi);
  const c = (dx: number, dy: number, dz: number) =>
    hash3(xi + dx, yi + dy, zi + dz);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u);
  const x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u);
  const x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 2 - 1;
}

/** 中心 (cx, cy) のまわりを回る向き（ラジアン）に、ノイズ（-1〜1）の揺らぎを足す */
export const swirlAngle = (
  x: number,
  y: number,
  cx0: number,
  cy0: number,
  n: number,
  wobble = 1.2,
) => Math.atan2(y - cy0, x - cx0) + Math.PI / 2 + n * wobble;

/** 速さの指定を数値（ノイズ時間の進み / 秒）に */
export const waveSpeed = (speed: "slow" | "fast" | number) =>
  speed === "slow" ? 0.12 : speed === "fast" ? 0.3 : speed;

/* ------------------------------ WavyBackground ------------------------------ */

export interface WavyBackgroundProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  colors?: string[];
  /** 波の線の太さ（px） */
  waveWidth?: number;
  /** canvas にかけるぼかし（px） */
  blur?: number;
  speed?: "slow" | "fast" | number;
  waveOpacity?: number;
  /** 波の振れ幅（高さに対する割合） */
  amplitude?: number;
}

export function WavyBackground({
  children,
  className,
  style,
  colors = ["#38bdf8", "#818cf8", "#c084fc", "#e879f9", "#22d3ee"],
  waveWidth = 50,
  blur = 10,
  speed = "fast",
  waveOpacity = 0.5,
  amplitude = 0.25,
}: WavyBackgroundProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  useCanvasLoop(ref, (ctx, { width, height, time }) => {
    const z = time * waveSpeed(speed);
    ctx.globalAlpha = waveOpacity;
    ctx.lineWidth = waveWidth;
    for (let i = 0; i < colors.length; i++) {
      ctx.strokeStyle = colors[i];
      ctx.beginPath();
      for (let x = -10; x <= width + 10; x += 8) {
        const y = noise3(x / 800, 0.3 * i, z) * height * amplitude;
        if (x === -10) ctx.moveTo(x, y + height * 0.5);
        else ctx.lineTo(x, y + height * 0.5);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  // blur は canvas 要素の CSS で（ctx.filter に対応しないブラウザがあるため）
  useEffect(() => {
    if (ref.current)
      ref.current.style.filter = blur > 0 ? `blur(${blur}px)` : "";
  }, [blur]);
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

/* ------------------------------ Vortex ------------------------------ */

export interface VortexProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  particleCount?: number;
  /** 色相の基準（0〜360）と幅 */
  baseHue?: number;
  hueRange?: number;
  /** 粒子の速さ（px / 秒） */
  speed?: number;
  /** 軌跡の長さ（点の数） */
  trail?: number;
  /** 粒子の太さ（px） */
  lineWidth?: number;
}

export function Vortex({
  children,
  className,
  style,
  particleCount = 360,
  baseHue = 220,
  hueRange = 100,
  speed = 60,
  trail = 8,
  lineWidth = 1.4,
}: VortexProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  type P = { pts: [number, number][]; life: number; ttl: number; hue: number };
  const parts = useRef<P[]>([]);
  const spawn = (w: number, h: number): P => {
    const x = Math.random() * w;
    const y = Math.random() * h;
    return {
      pts: [[x, y]],
      life: 0,
      ttl: 2 + Math.random() * 5,
      hue: baseHue + Math.random() * hueRange,
    };
  };
  useCanvasLoop(
    ref,
    (ctx, { width, height, time, dt }) => {
      const cxm = width / 2;
      const cym = height / 2;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      const list = parts.current;
      for (let i = 0; i < list.length; i++) {
        let p = list[i];
        const [x, y] = p.pts[p.pts.length - 1];
        const a = swirlAngle(
          x,
          y,
          cxm,
          cym,
          noise3(x * 0.004, y * 0.004, time * 0.2),
        );
        const nx = x + Math.cos(a) * speed * dt;
        const ny = y + Math.sin(a) * speed * dt;
        p.pts.push([nx, ny]);
        if (p.pts.length > trail) p.pts.shift();
        p.life += dt;
        if (
          p.life > p.ttl ||
          nx < -20 ||
          ny < -20 ||
          nx > width + 20 ||
          ny > height + 20
        ) {
          p = spawn(width, height);
          list[i] = p;
        }
        if (p.pts.length < 2) continue;
        // 生まれた直後と消える直前は薄く
        const t = p.life / p.ttl;
        ctx.globalAlpha =
          Math.max(0, Math.min(1, Math.sin(Math.PI * Math.min(1, t)))) * 0.9;
        ctx.strokeStyle = `hsl(${p.hue % 360} 90% 60%)`;
        ctx.beginPath();
        ctx.moveTo(p.pts[0][0], p.pts[0][1]);
        for (let k = 1; k < p.pts.length; k++)
          ctx.lineTo(p.pts[k][0], p.pts[k][1]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    (w, h) => {
      parts.current = Array.from({ length: particleCount }, () => {
        const p = spawn(w, h);
        p.life = Math.random() * p.ttl;
        // 止めた 1 枚（reduced-motion）でも渦が見えるよう、最初から少し軌跡を伸ばしておく
        for (let k = 1; k < trail; k++) {
          const [x, y] = p.pts[p.pts.length - 1];
          const a = swirlAngle(
            x,
            y,
            w / 2,
            h / 2,
            noise3(x * 0.004, y * 0.004, 0),
          );
          p.pts.push([x + Math.cos(a) * 3, y + Math.sin(a) * 3]);
        }
        return p;
      });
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
