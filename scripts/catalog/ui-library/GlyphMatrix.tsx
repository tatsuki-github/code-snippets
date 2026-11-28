/**
 * GlyphMatrix — 文字や記号の格子が波のように入れ替わる背景・ロゴ表示
 *
 * 設計参考: Magic UI Glyph Matrix
 * - 格子の各セルに字形を置き、斜めに進む波（waveIntensity）で明るさを、波の位相で字形の入れ替わり（glyphIndex）を決める純粋関数
 * - text を渡すと、その文字を小さな canvas に描いて形を読み取り（textMask）、形の内側のセルを明るい色で描く（ロゴ表示）
 * - canvas は rAF で 20fps 程度に間引いて描く。devicePixelRatio とリサイズに追従し、破棄時に rAF と Observer を止める
 * - text があれば role="img" + aria-label（文字の羅列は読ませない）、背景として使うときは aria-hidden
 * - prefers-reduced-motion では 1 フレームだけ描いて止める
 */

import { ReactNode, useEffect, useRef, useState } from "react";

export const GLYPH_SETS = {
  katakana:
    "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン",
  binary: "01",
  symbols: "+-*/=<>#%&@$?!",
  blocks: "░▒▓█▚▞▙▟",
} as const;

/** 列・行から 0〜1 の擬似乱数（同じセルなら同じ値） */
export function cellHash(col: number, row: number): number {
  let x = Math.imul(col * 374761393 + row * 668265263, 1274126177);
  x ^= x >>> 13;
  x = Math.imul(x, 1103515245);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** 斜めに進む波の明るさ（0〜1） */
export function waveIntensity(
  col: number,
  row: number,
  t: number,
  speed = 1,
): number {
  return 0.5 + 0.5 * Math.sin(t * speed * 2 - (col * 0.35 + row * 0.22));
}

/** セルの字形の番号。波が通るたびに次の字形へ進む */
export function glyphIndex(
  col: number,
  row: number,
  t: number,
  count: number,
  speed = 1,
): number {
  if (count <= 0) return 0;
  const phase = (t * speed * 2 - (col * 0.35 + row * 0.22)) / (Math.PI * 2);
  const base = Math.floor(cellHash(col, row) * count);
  const step = Math.floor(phase + cellHash(row, col));
  return (((base + step) % count) + count) % count;
}

/** 文字を cols × rows に描いた canvas の alpha から、形の内側かどうか */
export function maskFromAlpha(
  alpha: Uint8ClampedArray,
  cols: number,
  rows: number,
  threshold = 96,
): boolean[] {
  const out: boolean[] = [];
  for (let i = 0; i < cols * rows; i++) out.push(alpha[i * 4 + 3] >= threshold);
  return out;
}

function textMask(
  text: string,
  cols: number,
  rows: number,
  font: string,
): boolean[] | null {
  try {
    const c = document.createElement("canvas");
    c.width = cols;
    c.height = rows;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.fillStyle = "#000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = rows * 0.8;
    ctx.font = `900 ${size}px ${font}`;
    const w = ctx.measureText(text).width;
    if (w > cols * 0.9) {
      size *= (cols * 0.9) / w;
      ctx.font = `900 ${size}px ${font}`;
    }
    ctx.fillText(text, cols / 2, rows / 2);
    return maskFromAlpha(ctx.getImageData(0, 0, cols, rows).data, cols, rows);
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

export interface GlyphMatrixProps {
  /** ロゴとして浮かび上がらせる文字（省略時は背景） */
  text?: string;
  /** 読み上げ名（既定は text） */
  label?: string;
  /** 使う字形。GLYPH_SETS のキーか任意の文字列 */
  glyphs?: keyof typeof GLYPH_SETS | string;
  /** 1 セルの大きさ（px） */
  cellSize?: number;
  color?: string;
  /** text の内側の色 */
  highlight?: string;
  background?: string;
  speed?: number;
  font?: string;
  children?: ReactNode;
  className?: string;
}

export function GlyphMatrix({
  text,
  label,
  glyphs = "katakana",
  cellSize = 14,
  color = "#166534",
  highlight = "#86efac",
  background = "#020617",
  speed = 1,
  font = "system-ui, sans-serif",
  children,
  className = "",
}: GlyphMatrixProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const chars = Array.from(
    glyphs in GLYPH_SETS
      ? GLYPH_SETS[glyphs as keyof typeof GLYPH_SETS]
      : glyphs,
  );
  const charKey = chars.join("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const set = Array.from(charKey);
    let ctx: CanvasRenderingContext2D | null = null;
    let raf = 0;
    let last = 0;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    let mask: boolean[] | null = null;
    let sized = false;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      cols = Math.max(1, Math.floor(w / cellSize));
      rows = Math.max(1, Math.floor(h / cellSize));
      mask = text ? textMask(text, cols, rows, font) : null;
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
      }
      if (!ctx) return;
      if (!sized) resize();
      if (!reduced && now - last < 50) {
        raf = requestAnimationFrame(frame);
        return;
      }
      last = now;
      const t = reduced ? 0 : now / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `${Math.round(cellSize * 0.8)}px ui-monospace, monospace`;
      const ox = (w - cols * cellSize) / 2 + cellSize / 2;
      const oy = (h - rows * cellSize) / 2 + cellSize / 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const inside = mask ? mask[r * cols + c] : false;
          const wave = waveIntensity(c, r, t, speed);
          ctx.globalAlpha = inside
            ? 0.65 + 0.35 * wave
            : (mask ? 0.12 : 0.2) + 0.55 * wave * wave;
          ctx.fillStyle = inside ? highlight : color;
          ctx.fillText(
            set[glyphIndex(c, r, t, set.length, speed)] ?? "",
            ox + c * cellSize,
            oy + r * cellSize,
          );
        }
      }
      ctx.globalAlpha = 1;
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
  }, [
    charKey,
    text,
    cellSize,
    color,
    highlight,
    background,
    speed,
    font,
    reduced,
  ]);

  const name = label ?? text;
  return (
    <div
      data-motion={reduced ? "reduced" : "full"}
      className={["relative overflow-hidden", className].join(" ")}
      style={{ background }}
    >
      <canvas
        ref={canvasRef}
        role={name ? "img" : undefined}
        aria-label={name || undefined}
        aria-hidden={name ? undefined : true}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {children && <div className="relative">{children}</div>}
    </div>
  );
}
