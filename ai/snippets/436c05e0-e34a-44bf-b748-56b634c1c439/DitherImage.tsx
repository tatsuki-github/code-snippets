/**
 * DitherImage — Bayer 行列の組織的ディザで画像を 2 色化して表示（DitherImage）／ディザの点が波打つ背景（DitherField）
 *
 * 設計参考: Magic UI Dither, Aceternity UI Dither Shader
 * - bayerMatrix(n) は 2・4・8・16 次の Bayer 行列を再帰的に作る。ditherPixels は明るさとしきい値を比べて 2 色に塗り分ける純粋関数
 * - 画像は pixelSize 分の 1 に縮めて読み、ディザ後に補間なしで拡大する（ドットがくっきり残る）
 * - 画像は URL / data URI か canvas に描く関数で渡す。別オリジンで getImageData が失敗したら文言を出す
 * - DitherField は波の値（ditherWave）を同じしきい値で 2 値化して毎フレーム描く装飾背景（aria-hidden）。中身を上に重ねられる
 * - canvas の取得は requestAnimationFrame の中。prefers-reduced-motion では DitherField を 1 フレームだけ描いて止める
 */

import { ReactNode, useEffect, useRef, useState } from "react";

export type PixelSource =
  | string
  | ((ctx: CanvasRenderingContext2D, width: number, height: number) => void);
export type Rgb = [number, number, number];

/** n 次（2 の累乗）の Bayer 行列。値は 0〜n*n-1 */
export function bayerMatrix(n: number): number[][] {
  let m: number[][] = [[0]];
  const size = Math.max(1, 2 ** Math.round(Math.log2(Math.max(1, n))));
  while (m.length < size) {
    const k = m.length;
    const next: number[][] = Array.from({ length: k * 2 }, () =>
      new Array<number>(k * 2).fill(0),
    );
    for (let y = 0; y < k; y++) {
      for (let x = 0; x < k; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + k] = v + 2;
        next[y + k][x] = v + 3;
        next[y + k][x + k] = v + 1;
      }
    }
    m = next;
  }
  return m;
}

/** "#rgb" / "#rrggbb" を [r, g, b] に（読めなければ黒） */
export function parseHexColor(hex: string): Rgb {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export interface DitherOptions {
  /** Bayer 行列の次数（2 / 4 / 8 / 16） */
  matrixSize?: number;
  dark?: Rgb;
  light?: Rgb;
  /** 明るさの補正（-1〜1。正で明るめ） */
  bias?: number;
}

/** 組織的ディザで 2 色化したピクセル配列 */
export function ditherPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  {
    matrixSize = 4,
    dark = [17, 24, 39],
    light = [249, 250, 251],
    bias = 0,
  }: DitherOptions = {},
): Uint8ClampedArray {
  const m = bayerMatrix(matrixSize);
  const n = m.length;
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3] / 255;
      // 透明部分は明るい側に寄せる
      const lum =
        ((0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) * a +
          255 * (1 - a)) /
          255 +
        bias;
      const threshold = (m[y % n][x % n] + 0.5) / (n * n);
      const c = lum > threshold ? light : dark;
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
      out[i + 3] = 255;
    }
  }
  return out;
}

/** DitherField の波（0〜1）。2 つの正弦波と中心からの同心円を重ねる */
export function ditherWave(
  x: number,
  y: number,
  t: number,
  scale = 0.08,
): number {
  const v =
    Math.sin(x * scale + t) +
    Math.sin((y * scale) / 1.3 - t * 0.8) +
    Math.sin(Math.hypot(x, y) * scale * 0.7 - t * 1.2);
  return (v + 3) / 6;
}

function loadPixels(
  source: PixelSource,
  width: number,
  height: number,
): Promise<ImageData | null> {
  return new Promise((resolve) => {
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      ctx = c.getContext("2d", { willReadFrequently: true });
    } catch {
      ctx = null;
    }
    if (!ctx) return resolve(null);
    const c2 = ctx;
    const read = () => {
      try {
        resolve(c2.getImageData(0, 0, width, height));
      } catch {
        resolve(null);
      }
    };
    if (typeof source === "function") {
      try {
        source(c2, width, height);
      } catch {
        return resolve(null);
      }
      return read();
    }
    const img = new Image();
    if (/^https?:/i.test(source)) img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        c2.drawImage(img, 0, 0, width, height);
      } catch {
        return resolve(null);
      }
      read();
    };
    img.onerror = () => resolve(null);
    img.src = source;
  });
}

function getContext(
  canvas: HTMLCanvasElement | null,
): CanvasRenderingContext2D | null {
  if (!canvas) return null;
  try {
    return canvas.getContext("2d");
  } catch {
    return null;
  }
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

export interface DitherImageProps {
  src: PixelSource;
  alt: string;
  width?: number;
  height?: number;
  /** ディザ 1 ドットの大きさ（px） */
  pixelSize?: number;
  matrixSize?: 2 | 4 | 8 | 16;
  darkColor?: string;
  lightColor?: string;
  bias?: number;
  className?: string;
}

export function DitherImage({
  src,
  alt,
  width = 320,
  height = 200,
  pixelSize = 2,
  matrixSize = 4,
  darkColor = "#111827",
  lightColor = "#f9fafb",
  bias = 0,
  className = "",
}: DitherImageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    const raf = requestAnimationFrame(async () => {
      const canvas = canvasRef.current;
      const ctx = getContext(canvas);
      if (!canvas || !ctx) return;
      const sw = Math.max(1, Math.round(width / pixelSize));
      const sh = Math.max(1, Math.round(height / pixelSize));
      const pixels = await loadPixels(src, sw, sh);
      if (cancelled) return;
      if (!pixels) {
        setStatus("failed");
        return;
      }
      const out = ditherPixels(pixels.data, sw, sh, {
        matrixSize,
        dark: parseHexColor(darkColor),
        light: parseHexColor(lightColor),
        bias,
      });
      const tmp = document.createElement("canvas");
      tmp.width = sw;
      tmp.height = sh;
      const t = getContext(tmp);
      if (!t) return;
      t.putImageData(new ImageData(new Uint8ClampedArray(out), sw, sh), 0, 0);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
      setStatus("ready");
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [src, width, height, pixelSize, matrixSize, darkColor, lightColor, bias]);

  return (
    <div
      className={["relative inline-block", className].join(" ")}
      style={{ width, height, background: lightColor }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={alt}
        aria-busy={status === "loading" || undefined}
        className="block h-full w-full"
        style={{ imageRendering: "pixelated" }}
      />
      {status === "failed" && (
        <p className="absolute inset-0 flex items-center justify-center text-xs text-slate-500">
          画像を読み込めませんでした
        </p>
      )}
    </div>
  );
}

export interface DitherFieldProps {
  children?: ReactNode;
  /** 1 ドットの大きさ（px） */
  cellSize?: number;
  matrixSize?: 2 | 4 | 8 | 16;
  /** 点の色 */
  color?: string;
  background?: string;
  /** 波の速さ（1 で標準） */
  speed?: number;
  /** 波の細かさ */
  scale?: number;
  className?: string;
}

export function DitherField({
  children,
  cellSize = 4,
  matrixSize = 8,
  color = "#6366f1",
  background = "#020617",
  speed = 1,
  scale = 0.08,
  className = "",
}: DitherFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    let raf = 0;
    let last = 0;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let sized = false;
    const m = bayerMatrix(matrixSize);
    const n = m.length;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      sized = true;
    };
    const frame = (now: number) => {
      raf = 0;
      if (!ctx) ctx = getContext(canvas);
      if (!ctx) return;
      if (!sized) resize();
      if (!reduced && now - last < 33) {
        raf = requestAnimationFrame(frame);
        return;
      }
      last = now;
      const t = reduced ? 0 : (now / 1000) * speed;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = color;
      const cols = Math.ceil(w / cellSize);
      const rows = Math.ceil(h / cellSize);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const v =
            ditherWave(x * cellSize, y * cellSize, t, scale / cellSize) * 0.9;
          if (v > (m[y % n][x % n] + 0.5) / (n * n))
            ctx.fillRect(
              x * cellSize,
              y * cellSize,
              cellSize * 0.8,
              cellSize * 0.8,
            );
        }
      }
      if (!reduced) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        sized = false;
        if (reduced && !raf) raf = requestAnimationFrame(frame);
      });
      ro.observe(canvas);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [cellSize, matrixSize, color, background, speed, scale, reduced]);

  return (
    <div
      data-motion={reduced ? "reduced" : "full"}
      className={["relative overflow-hidden", className].join(" ")}
      style={{ background }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {children && <div className="relative">{children}</div>}
    </div>
  );
}
