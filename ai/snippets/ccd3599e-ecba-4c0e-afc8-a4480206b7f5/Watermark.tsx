/**
 * Watermark — 画面・領域に「社外秘」や閲覧者名・日時を斜めに敷き詰める透かし（情報漏えいの抑止）
 *
 * 設計参考: Ant Design Watermark
 * - 文字を SVG で描き、data URI の背景画像として敷き詰める（canvas 不要・SSR でもそのまま出る）
 * - 複数行（閲覧者名と日時など）・角度・間隔・色・文字サイズを指定できる
 * - 透かしは pointer-events: none で、下の操作を邪魔しない。読み上げ対象外（aria-hidden）
 * - fullPage で画面全体に固定表示。※DevTools で消せるため、画面キャプチャ対策の「抑止」であって防止ではない
 */

import { ReactNode, useMemo } from "react";

interface WatermarkProps {
  content: string | string[];
  children?: ReactNode;
  /** 回転角（度） */
  rotate?: number;
  gapX?: number;
  gapY?: number;
  fontSize?: number;
  color?: string;
  fullPage?: boolean;
  zIndex?: number;
  className?: string;
}

const escapeXml = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c]!);

/** 透かし 1 枚分の SVG（文字の幅は全角 1 文字 = fontSize として概算） */
export function watermarkSvg(lines: string[], { rotate = -22, gapX = 120, gapY = 100, fontSize = 14, color = "rgba(15,23,42,0.12)" } = {}) {
  const width = Math.max(...lines.map((l) => [...l].reduce((w, ch) => w + (ch.charCodeAt(0) > 0xff ? fontSize : fontSize * 0.6), 0)), fontSize) + gapX;
  const lineHeight = fontSize * 1.4;
  const height = lines.length * lineHeight + gapY;
  const text = lines
    .map((l, i) => `<tspan x="50%" dy="${i === 0 ? -((lines.length - 1) * lineHeight) / 2 : lineHeight}">${escapeXml(l)}</tspan>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(width)}" height="${Math.ceil(height)}"><text x="50%" y="50%" fill="${escapeXml(color)}" font-size="${fontSize}" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle" transform="rotate(${rotate} ${width / 2} ${height / 2})">${text}</text></svg>`;
  return { url: `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`, width: Math.ceil(width), height: Math.ceil(height) };
}

export function Watermark({ content, children, rotate, gapX, gapY, fontSize, color, fullPage = false, zIndex = 30, className = "" }: WatermarkProps) {
  const lines = Array.isArray(content) ? content : [content];
  const key = lines.join("\n");
  const tile = useMemo(() => watermarkSvg(lines, { rotate, gapX, gapY, fontSize, color }), [key, rotate, gapX, gapY, fontSize, color]); // eslint-disable-line react-hooks/exhaustive-deps
  const layer = (
    <div
      aria-hidden
      data-watermark=""
      className={[fullPage ? "fixed" : "absolute", "pointer-events-none inset-0 select-none"].join(" ")}
      style={{ zIndex, backgroundImage: tile.url, backgroundRepeat: "repeat", backgroundSize: `${tile.width}px ${tile.height}px` }}
    />
  );
  if (fullPage && !children) return layer;
  return (
    <div className={["relative", className].join(" ")}>
      {children}
      {layer}
    </div>
  );
}
