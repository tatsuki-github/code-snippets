/**
 * NoiseTexture — ざらつき（フィルムグレイン）を重ねる SVG ノイズ、ノイズ入りの動くグラデーション、canvas で流れる雲
 *
 * 設計参考: Magic UI Noise Texture, Aceternity Noise Background, Aceternity Cloud Shader（WebGL を使わない代替）
 * - NoiseTexture は SVG の feTurbulence を 1 枚重ねるだけ。粒の細かさ（baseFrequency）・濃さ・合成モードを props で変えられる
 * - NoiseBackground は大きく引き伸ばしたグラデーションの位置を CSS で動かし、その上に NoiseTexture を重ねる
 * - CloudBackground は自前のバリューノイズ（valueNoise / fbm）を縮小した ImageData に描いて拡大し、少ない計算で雲を流す
 * - canvas は rAF の中で描き始め、画面外・タブ非表示では止め、devicePixelRatio と ResizeObserver に追従する
 * - prefers-reduced-motion ではグラデーションと雲を止める（模様は残す）。装飾なので aria-hidden・pointer-events-none
 */

import {
  CSSProperties,
  ReactNode,
  RefObject,
  useEffect,
  useId,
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
export function hash2(x: number, y: number, seed = 0) {
  let h =
    (Math.imul(x | 0, 374761393) +
      Math.imul(y | 0, 668265263) +
      Math.imul(seed | 0, 982451653)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** 2 次元バリューノイズ（0〜1）。格子点の乱数を smoothstep で補間する */
export function valueNoise(x: number, y: number, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const tx = smooth(x - xi);
  const ty = smooth(y - yi);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

/** 周波数を倍にしながら重ねたノイズ（fractal Brownian motion、0〜1） */
export function fbm(x: number, y: number, octaves = 4, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * f, y * f, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return norm ? sum / norm : 0;
}

/** "rgb(r g b)" / "rgb(r, g, b)" / "#rrggbb" / "#rgb" を [r, g, b] に（読めなければ白） */
export function parseColor(color: string): [number, number, number] {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (c) => c + c) : hex[1];
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  const rgb = color.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  return rgb ? [+rgb[1], +rgb[2], +rgb[3]] : [255, 255, 255];
}

/* ------------------------------ NoiseTexture ------------------------------ */

export interface NoiseTextureProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 粒の細かさ（大きいほど細かい） */
  baseFrequency?: number;
  numOctaves?: number;
  opacity?: number;
  /** 重ね方（overlay・soft-light・multiply など） */
  blendMode?: CSSProperties["mixBlendMode"];
  seed?: number;
}

function NoiseSvg({
  baseFrequency,
  numOctaves,
  seed,
}: {
  baseFrequency: number;
  numOctaves: number;
  seed: number;
}) {
  const id = `noise-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg className="absolute inset-0 h-full w-full">
      <filter id={id}>
        <feTurbulence
          type="fractalNoise"
          baseFrequency={baseFrequency}
          numOctaves={numOctaves}
          seed={seed}
          stitchTiles="stitch"
        />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  );
}

export function NoiseTexture({
  children,
  className,
  style,
  baseFrequency = 0.8,
  numOctaves = 3,
  opacity = 0.35,
  blendMode = "overlay",
  seed = 2,
}: NoiseTextureProps) {
  const layerStyle: CSSProperties = { opacity, mixBlendMode: blendMode };
  const svg = (
    <NoiseSvg
      baseFrequency={baseFrequency}
      numOctaves={numOctaves}
      seed={seed}
    />
  );
  if (children == null) {
    return (
      <div
        aria-hidden
        data-noise=""
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={{ ...style, ...layerStyle }}
      >
        {svg}
      </div>
    );
  }
  // 中身の上にざらつきを重ねる（中身を含めて質感を付ける）
  return (
    <div className={cx("relative overflow-hidden", className)} style={style}>
      <div className="relative">{children}</div>
      <div
        aria-hidden
        data-noise=""
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={layerStyle}
      >
        {svg}
      </div>
    </div>
  );
}

/* ------------------------------ NoiseBackground ------------------------------ */

export interface NoiseBackgroundProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** グラデーションの色（2 色以上） */
  colors?: string[];
  /** 1 往復の秒数 */
  duration?: number;
  noiseOpacity?: number;
}

export function NoiseBackground({
  children,
  className,
  style,
  colors = [
    "rgb(99 102 241)",
    "rgb(236 72 153)",
    "rgb(14 165 233)",
    "rgb(168 85 247)",
  ],
  duration = 12,
  noiseOpacity = 0.4,
}: NoiseBackgroundProps) {
  const reduced = useReducedMotion();
  const layer = (
    <>
      <style>{`@keyframes noise-bg-shift{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}`}</style>
      <div
        data-noise-gradient=""
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(120deg, ${(colors.length > 1 ? colors : [...colors, ...colors]).join(", ")})`,
          backgroundSize: "300% 300%",
          animationName: reduced ? undefined : "noise-bg-shift",
          animationDuration: `${duration}s`,
          animationTimingFunction: "ease-in-out",
          animationIterationCount: "infinite",
        }}
      />
      <div
        className="absolute inset-0"
        style={{ opacity: noiseOpacity, mixBlendMode: "overlay" }}
      >
        <NoiseSvg baseFrequency={0.75} numOctaves={3} seed={5} />
      </div>
    </>
  );
  const motion = reduced ? "reduce" : "full";
  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={motion}
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={style}
      >
        {layer}
      </div>
    );
  }
  return (
    <div
      data-motion={motion}
      className={cx("relative overflow-hidden", className)}
      style={style}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {layer}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

/* ------------------------------ CloudBackground ------------------------------ */

export interface CloudBackgroundProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 雲の色 */
  color?: string;
  /** 空の色 */
  skyColor?: string;
  /** 流れる速さ（1 秒あたりのノイズ座標） */
  speed?: number;
  /** 雲の大きさ（大きいほど大きな塊） */
  scale?: number;
  /** 雲の量（0〜1） */
  coverage?: number;
  /** 計算する解像度の縮小率（大きいほど軽く・ぼやける） */
  downsample?: number;
  seed?: number;
}

export function CloudBackground({
  children,
  className,
  style,
  color = "rgb(255 255 255)",
  skyColor = "rgb(56 130 246)",
  speed = 0.08,
  scale = 3,
  coverage = 0.5,
  downsample = 6,
  seed = 1,
}: CloudBackgroundProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const buffer = useRef<{
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    image: ImageData;
  } | null>(null);
  useCanvasLoop(ref, (ctx, { width, height, time }) => {
    const w = Math.max(1, Math.ceil(width / downsample));
    const h = Math.max(1, Math.ceil(height / downsample));
    let b = buffer.current;
    if (!b || b.image.width !== w || b.image.height !== h) {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const bctx = canvas.getContext("2d");
      if (!bctx) return;
      b = { canvas, ctx: bctx, image: bctx.createImageData(w, h) };
      buffer.current = b;
    }
    const [cr, cg, cb] = parseColor(color);
    const [sr, sg, sb] = parseColor(skyColor);
    const data = b.image.data;
    const aspect = w / h;
    const threshold = 1 - Math.min(1, Math.max(0, coverage));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = fbm(
          (x / w) * scale * aspect + time * speed,
          (y / h) * scale + time * speed * 0.3,
          4,
          seed,
        );
        const t = Math.min(1, Math.max(0, (n - threshold * 0.8) / 0.35));
        const i = (y * w + x) * 4;
        data[i] = sr + (cr - sr) * t;
        data[i + 1] = sg + (cg - sg) * t;
        data[i + 2] = sb + (cb - sb) * t;
        data[i + 3] = 255;
      }
    }
    b.ctx.putImageData(b.image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(b.canvas, 0, 0, width, height);
  });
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
