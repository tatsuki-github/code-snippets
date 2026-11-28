/**
 * BackgroundPattern — ドット・方眼・斜線・六角形・細線の静的な背景パターンと、端を消すフェード用マスク
 *
 * 設計参考: Magic UI Dot Pattern, Magic UI Grid Pattern, Magic UI Striped Pattern, Magic UI Hexagon Pattern, Aceternity Grid and Dot Backgrounds, Aceternity Scales
 * - SVG の <pattern> を 1 枚敷くだけなので、要素数が画面の大きさに比例しない（大きなヒーローでも軽い）
 * - 子要素なしなら親を absolute inset-0 で覆い、子要素ありなら relative の枠に背景と中身を重ねる
 * - 装飾なので aria-hidden・pointer-events-none。色・間隔・線の太さは props で変えられる
 * - mask="radial" / "top" / "bottom" / "y" / "x" で、中央だけ見せる・上下を消すフェードをかけられる
 * - GridPattern は squares で強調する升目（[列, 行]）を塗れる。アニメーションはないので reduced-motion の影響を受けない
 */

import { CSSProperties, ReactNode, useId } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type PatternMask = "none" | "radial" | "top" | "bottom" | "y" | "x";

/** フェード用マスクの CSS（mask-image）。top = 上を消す、bottom = 下を消す、y = 上下、x = 左右 */
export function fadeMask(mask: PatternMask = "none"): string | undefined {
  switch (mask) {
    case "radial":
      return "radial-gradient(ellipse at center, #000 30%, transparent 75%)";
    case "top":
      return "linear-gradient(to bottom, transparent, #000 45%)";
    case "bottom":
      return "linear-gradient(to top, transparent, #000 45%)";
    case "y":
      return "linear-gradient(to bottom, transparent, #000 25%, #000 75%, transparent)";
    case "x":
      return "linear-gradient(to right, transparent, #000 25%, #000 75%, transparent)";
    default:
      return undefined;
  }
}

/** mask を style に変換（Safari 向けの -webkit- 付きも入れる） */
export function maskStyle(mask: PatternMask = "none"): CSSProperties {
  const m = fadeMask(mask);
  return m ? { maskImage: m, WebkitMaskImage: m } : {};
}

/** useId を SVG の id / url(#...) に安全な文字だけにする */
export const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, "");

/** 尖った頂点が上の六角形の頂点（中心 cx, cy・外接半径 r） */
export function hexPoints(
  cx0: number,
  cy0: number,
  r: number,
): [number, number][] {
  return Array.from({ length: 6 }, (_, k) => {
    const a = ((-90 + 60 * k) * Math.PI) / 180;
    return [
      +(cx0 + r * Math.cos(a)).toFixed(3),
      +(cy0 + r * Math.sin(a)).toFixed(3),
    ];
  });
}

/** 六角形を敷き詰める 1 タイルの大きさ（幅 √3r・高さ 3r） */
export const hexTile = (r: number) => ({
  width: +(Math.sqrt(3) * r).toFixed(3),
  height: 3 * r,
});

export type ScalesDirection = "diagonal" | "horizontal" | "vertical";

/** 細い線を一定間隔で繰り返すグラデーション */
export function scalesGradient(
  direction: ScalesDirection,
  color: string,
  gap = 8,
  thickness = 1,
): string {
  const angle =
    direction === "horizontal" ? 0 : direction === "vertical" ? 90 : 45;
  return `repeating-linear-gradient(${angle}deg, ${color} 0 ${thickness}px, transparent ${thickness}px ${gap}px)`;
}

interface FrameProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  mask?: PatternMask;
  layer: ReactNode;
  layerStyle?: CSSProperties;
}

/** 子なし = 親を覆う、子あり = 背景と中身を重ねる */
function Frame({
  children,
  className,
  style,
  mask,
  layer,
  layerStyle,
}: FrameProps) {
  const layerCss = { ...maskStyle(mask), ...layerStyle };
  if (children == null) {
    return (
      <div
        aria-hidden
        data-background-pattern=""
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={{ ...style, ...layerCss }}
      >
        {layer}
      </div>
    );
  }
  return (
    <div className={cx("relative overflow-hidden", className)} style={style}>
      <div
        aria-hidden
        data-background-pattern=""
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={layerCss}
      >
        {layer}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

interface CommonProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  mask?: PatternMask;
  /** 線・点の色 */
  color?: string;
}

function SvgFill({
  id,
  width,
  height,
  children,
  x = 0,
  y = 0,
}: {
  id: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  children: ReactNode;
}) {
  return (
    <svg className="absolute inset-0 h-full w-full">
      <defs>
        <pattern
          id={id}
          width={width}
          height={height}
          x={x}
          y={y}
          patternUnits="userSpaceOnUse"
        >
          {children}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

export interface DotPatternProps extends CommonProps {
  /** 点の間隔（px） */
  gap?: number;
  radius?: number;
}

/** 等間隔の点 */
export function DotPattern({
  gap = 16,
  radius = 1,
  color = "rgb(148 163 184 / 0.7)",
  ...rest
}: DotPatternProps) {
  const id = `dot-${safeId(useId())}`;
  return (
    <Frame
      {...rest}
      layer={
        <SvgFill id={id} width={gap} height={gap}>
          <circle cx={gap / 2} cy={gap / 2} r={radius} fill={color} />
        </SvgFill>
      }
    />
  );
}

export interface GridPatternProps extends CommonProps {
  /** 升目の大きさ（px） */
  size?: number;
  strokeWidth?: number;
  /** 破線にする（例: "4 2"） */
  strokeDasharray?: string;
  /** 強調する升目 [列, 行]（0 始まり） */
  squares?: [number, number][];
  squareColor?: string;
  /** 升目の起点をずらす */
  offset?: [number, number];
}

/** 方眼。squares で特定の升目を塗る */
export function GridPattern({
  size = 40,
  strokeWidth = 1,
  strokeDasharray,
  squares = [],
  squareColor = "rgb(148 163 184 / 0.25)",
  offset = [0, 0],
  color = "rgb(148 163 184 / 0.45)",
  ...rest
}: GridPatternProps) {
  const id = `grid-${safeId(useId())}`;
  const [ox, oy] = offset;
  return (
    <Frame
      {...rest}
      layer={
        <svg className="absolute inset-0 h-full w-full">
          <defs>
            <pattern
              id={id}
              width={size}
              height={size}
              x={ox}
              y={oy}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M${size} 0H0V${size}`}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeDasharray={strokeDasharray}
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${id})`} />
          {squares.map(([c, r]) => (
            <rect
              key={`${c}-${r}`}
              data-grid-square=""
              x={c * size + ox + strokeWidth / 2}
              y={r * size + oy + strokeWidth / 2}
              width={size - strokeWidth}
              height={size - strokeWidth}
              fill={squareColor}
            />
          ))}
        </svg>
      }
    />
  );
}

export interface StripedPatternProps extends CommonProps {
  /** 斜線の向き（left = 左上がり、right = 右上がり） */
  direction?: "left" | "right";
  gap?: number;
  strokeWidth?: number;
}

/** 斜線 */
export function StripedPattern({
  direction = "right",
  gap = 10,
  strokeWidth = 1,
  color = "rgb(148 163 184 / 0.5)",
  ...rest
}: StripedPatternProps) {
  const id = `stripe-${safeId(useId())}`;
  return (
    <Frame
      {...rest}
      layer={
        <svg className="absolute inset-0 h-full w-full">
          <defs>
            <pattern
              id={id}
              width={gap}
              height={gap}
              patternUnits="userSpaceOnUse"
              patternTransform={`rotate(${direction === "right" ? 45 : -45})`}
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2={gap}
                stroke={color}
                strokeWidth={strokeWidth}
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${id})`} />
        </svg>
      }
    />
  );
}

export interface HexagonPatternProps extends CommonProps {
  /** 六角形の外接半径（px） */
  radius?: number;
  strokeWidth?: number;
}

/** 六角形の敷き詰め（ハニカム） */
export function HexagonPattern({
  radius = 20,
  strokeWidth = 1,
  color = "rgb(148 163 184 / 0.5)",
  ...rest
}: HexagonPatternProps) {
  const id = `hex-${safeId(useId())}`;
  const { width, height } = hexTile(radius);
  // タイル内の 3 つの中心（上段中央・下段左右）。はみ出し分は pattern が切り取り、隣のタイルとつながる
  const centers: [number, number][] = [
    [width / 2, radius],
    [0, 2.5 * radius],
    [width, 2.5 * radius],
  ];
  return (
    <Frame
      {...rest}
      layer={
        <SvgFill id={id} width={width} height={height}>
          {centers.map(([x, y]) => (
            <polygon
              key={`${x}-${y}`}
              points={hexPoints(x, y, radius)
                .map((p) => p.join(","))
                .join(" ")}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
            />
          ))}
        </SvgFill>
      }
    />
  );
}

export interface ScalesPatternProps extends CommonProps {
  direction?: ScalesDirection;
  gap?: number;
  thickness?: number;
}

/** 細い線を密に並べた「目盛り」状の面（斜め・横・縦） */
export function ScalesPattern({
  direction = "diagonal",
  gap = 8,
  thickness = 1,
  color = "rgb(148 163 184 / 0.35)",
  ...rest
}: ScalesPatternProps) {
  return (
    <Frame
      {...rest}
      layer={null}
      layerStyle={{
        backgroundImage: scalesGradient(direction, color, gap, thickness),
      }}
    />
  );
}
