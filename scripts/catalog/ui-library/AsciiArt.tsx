/**
 * AsciiArt — 画像を ASCII 文字に変換して表示する（文字セット・列数を指定）
 *
 * 設計参考: Aceternity UI ASCII Art
 * - toAscii はピクセル配列を列数 × 行数のセルに分け、セルの平均の明るさを文字の濃さに対応させる純粋関数
 * - 等幅フォントの縦長を考えて、セルは横 1 : 縦 1/aspect にする（aspect 既定 0.55）
 * - 画像は URL / data URI か canvas に描く関数で渡す。別オリジンで getImageData が失敗したら try/catch して文言を出す
 * - 結果は <pre role="img" aria-label={alt}> で 1 枚の絵として読ませる（文字を 1 つずつ読み上げない）
 * - canvas の取得は requestAnimationFrame の中（jsdom / SSR 安全）。動きはないので reduced-motion の分岐は不要
 */

import { useEffect, useState } from "react";

/** よく使う文字セット（左ほど薄い） */
export const ASCII_CHARSETS = {
  standard: " .:-=+*#%@",
  simple: " .oO@",
  blocks: " ░▒▓█",
  detailed:
    " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
} as const;

export type PixelSource =
  | string
  | ((ctx: CanvasRenderingContext2D, width: number, height: number) => void);

/** 0〜255 の明るさ（透明部分は白い背景とみなす） */
export function luminance(r: number, g: number, b: number, a = 255): number {
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const alpha = a / 255;
  return l * alpha + 255 * (1 - alpha);
}

export interface AsciiOptions {
  columns: number;
  /** 左ほど薄い文字の並び */
  charset?: string;
  /** セルの横 / 縦の比（等幅フォントの字形に合わせる） */
  aspect?: number;
  /** 濃淡を反転する（暗い背景に明るい文字で出すとき） */
  invert?: boolean;
}

/** ピクセル配列を ASCII の行の配列にする */
export function toAscii(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  {
    columns,
    charset = ASCII_CHARSETS.standard,
    aspect = 0.55,
    invert = false,
  }: AsciiOptions,
): string[] {
  const chars = Array.from(charset);
  if (!chars.length || width <= 0 || height <= 0) return [];
  const cols = Math.max(1, Math.min(width, Math.round(columns)));
  const cellW = width / cols;
  const cellH = cellW / Math.max(0.1, aspect);
  const rows = Math.max(1, Math.min(height, Math.round(height / cellH)));
  const lines: string[] = [];
  for (let row = 0; row < rows; row++) {
    const y0 = Math.floor((row * height) / rows);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) * height) / rows));
    let line = "";
    for (let col = 0; col < cols; col++) {
      const x0 = Math.floor(col * cellW);
      const x1 = Math.max(x0 + 1, Math.floor((col + 1) * cellW));
      let sum = 0;
      let n = 0;
      for (let y = y0; y < y1 && y < height; y++) {
        for (let x = x0; x < x1 && x < width; x++) {
          const i = (y * width + x) * 4;
          sum += luminance(data[i], data[i + 1], data[i + 2], data[i + 3]);
          n++;
        }
      }
      const light = n ? sum / n / 255 : 1;
      const density = invert ? light : 1 - light;
      line +=
        chars[
          Math.min(
            chars.length - 1,
            Math.max(0, Math.round(density * (chars.length - 1))),
          )
        ];
    }
    lines.push(line);
  }
  return lines;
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

export interface AsciiArtProps {
  src: PixelSource;
  alt: string;
  /** 列数（横の文字数） */
  columns?: number;
  /** 文字セット（左ほど薄い）。ASCII_CHARSETS のキーか任意の文字列 */
  charset?: keyof typeof ASCII_CHARSETS | string;
  invert?: boolean;
  /** 元画像の縦横比を決めるサイズ（描画関数のときはこの大きさで描く） */
  width?: number;
  height?: number;
  /** 文字の大きさ（px） */
  fontSize?: number;
  color?: string;
  background?: string;
  className?: string;
}

export function AsciiArt({
  src,
  alt,
  columns = 80,
  charset = "standard",
  invert = false,
  width = 320,
  height = 200,
  fontSize = 8,
  color = "#0f172a",
  background = "transparent",
  className = "",
}: AsciiArtProps) {
  const [lines, setLines] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const chars =
    charset in ASCII_CHARSETS
      ? ASCII_CHARSETS[charset as keyof typeof ASCII_CHARSETS]
      : charset;

  useEffect(() => {
    let cancelled = false;
    // 列数に対して十分な解像度で読む（1 セルあたり約 2px）
    const sw = Math.max(columns * 2, 2);
    const sh = Math.max(2, Math.round((sw * height) / Math.max(1, width)));
    const raf = requestAnimationFrame(async () => {
      const pixels = await loadPixels(src, sw, sh);
      if (cancelled) return;
      if (!pixels) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setLines(
        toAscii(pixels.data, sw, sh, { columns, charset: chars, invert }),
      );
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [src, columns, chars, invert, width, height]);

  if (failed) {
    return (
      <p
        role="img"
        aria-label={alt}
        className={["text-xs text-slate-500", className].join(" ")}
      >
        画像を読み込めませんでした
      </p>
    );
  }
  return (
    <pre
      role="img"
      aria-label={alt}
      aria-busy={lines === null || undefined}
      className={["m-0 overflow-hidden font-mono", className].join(" ")}
      style={{
        fontSize,
        lineHeight: 1,
        letterSpacing: 0,
        color,
        background,
        minHeight: lines ? undefined : fontSize * 4,
      }}
    >
      {lines ? lines.join("\n") : ""}
    </pre>
  );
}
