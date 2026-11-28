/**
 * Mask — 画像や要素を形（スクワークル・円・六角形・ハート・星など）で切り抜く入れ物
 *
 * 設計参考: daisyUI Mask
 * - 形は 100×100 の SVG（多角形は頂点計算、曲線はパス）を作り、CSS mask-image の data URI として当てる
 * - mask-size: 100% 100% なので、縦横の大きさが変わっても形が伸び縮みして付いてくる（clip-path: path() と違い拡大に強い）
 * - 多角形の頂点は純粋関数 polygonPoints / starPoints で計算する（テスト・別用途に流用できる）
 * - 切り抜くだけの入れ物で意味は持たない。画像の alt は中身の img 側に付ける
 */

import { CSSProperties, ReactNode } from "react";

export type MaskShape =
  | "squircle"
  | "circle"
  | "hexagon"
  | "hexagon-2"
  | "heart"
  | "star"
  | "star-2"
  | "triangle"
  | "triangle-down"
  | "diamond"
  | "pentagon"
  | "decagon"
  | "parallelogram";

export const MASK_SHAPES: MaskShape[] = [
  "squircle",
  "circle",
  "hexagon",
  "hexagon-2",
  "heart",
  "star",
  "star-2",
  "triangle",
  "triangle-down",
  "diamond",
  "pentagon",
  "decagon",
  "parallelogram",
];

type Point = [number, number];

const round = (n: number) => Math.round(n * 100) / 100;

/** 正多角形の頂点（中心 50,50・半径 50）。rotationDeg=0 で最初の頂点が真上 */
export function polygonPoints(sides: number, rotationDeg = 0): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((rotationDeg + (360 / sides) * i - 90) * Math.PI) / 180;
    pts.push([round(50 + 50 * Math.cos(a)), round(50 + 50 * Math.sin(a))]);
  }
  return pts;
}

/** 星形の頂点（外側と内側を交互に）。inner は内側半径の割合 */
export function starPoints(spikes = 5, inner = 0.45): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 50 : 50 * inner;
    const a = ((180 / spikes) * i - 90) * (Math.PI / 180);
    pts.push([round(50 + r * Math.cos(a)), round(50 + r * Math.sin(a))]);
  }
  return pts;
}

/** 頂点を 0..100 の範囲に引き伸ばす（星や五角形の上下の余白をなくす） */
function fit(points: Point[]): Point[] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  return points.map(([x, y]) => [
    round(((x - minX) / (maxX - minX || 1)) * 100),
    round(((y - minY) / (maxY - minY || 1)) * 100),
  ]);
}

const PATHS: Partial<Record<MaskShape, string>> = {
  squircle: "M50 0C10 0 0 10 0 50s10 50 50 50 50-10 50-50S90 0 50 0Z",
  heart:
    "M50 96C22 74 0 56 0 31 0 14 13 3 28 3c10 0 18 5 22 13 4-8 12-13 22-13 15 0 28 11 28 28 0 25-22 43-50 65Z",
};

/** 形ごとの頂点（曲線の形は null） */
export function shapePoints(shape: MaskShape): Point[] | null {
  switch (shape) {
    case "hexagon":
      return fit(polygonPoints(6));
    case "hexagon-2":
      return fit(polygonPoints(6, 30));
    case "star":
      return fit(starPoints(5, 0.45));
    case "star-2":
      return fit(starPoints(5, 0.62));
    case "triangle":
      return [
        [50, 0],
        [100, 100],
        [0, 100],
      ];
    case "triangle-down":
      return [
        [0, 0],
        [100, 0],
        [50, 100],
      ];
    case "diamond":
      return [
        [50, 0],
        [100, 50],
        [50, 100],
        [0, 50],
      ];
    case "pentagon":
      return fit(polygonPoints(5));
    case "decagon":
      return fit(polygonPoints(10));
    case "parallelogram":
      return [
        [25, 0],
        [100, 0],
        [75, 100],
        [0, 100],
      ];
    default:
      return null;
  }
}

/** 形を 100×100 の SVG 文字列にする */
export function maskSvg(shape: MaskShape): string {
  const head =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">';
  if (shape === "circle")
    return `${head}<circle cx="50" cy="50" r="50"/></svg>`;
  const path = PATHS[shape];
  if (path) return `${head}<path d="${path}"/></svg>`;
  const pts = shapePoints(shape) ?? [];
  return `${head}<polygon points="${pts.map((p) => p.join(",")).join(" ")}"/></svg>`;
}

/** CSS の mask-image に入れる url("data:...") */
export function maskUrl(shape: MaskShape): string {
  return `url("data:image/svg+xml,${encodeURIComponent(maskSvg(shape))}")`;
}

/** mask-image を当てる inline style */
export function maskStyle(shape: MaskShape): CSSProperties {
  const url = maskUrl(shape);
  return {
    maskImage: url,
    WebkitMaskImage: url,
    maskSize: "100% 100%",
    WebkitMaskSize: "100% 100%",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskPosition: "center",
    WebkitMaskPosition: "center",
  };
}

export interface MaskProps {
  shape: MaskShape;
  children: ReactNode;
  /** 一辺の大きさ（px）。省略時は中身や className に任せる */
  size?: number;
  className?: string;
  style?: CSSProperties;
}

export function Mask({
  shape,
  children,
  size,
  className = "",
  style,
}: MaskProps) {
  return (
    <div
      data-mask={shape}
      className={[
        "relative inline-block shrink-0 overflow-hidden",
        className,
      ].join(" ")}
      style={{
        ...(size ? { width: size, height: size } : null),
        ...maskStyle(shape),
        ...style,
      }}
    >
      {children}
    </div>
  );
}
