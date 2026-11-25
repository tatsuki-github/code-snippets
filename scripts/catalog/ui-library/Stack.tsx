/**
 * Stack / Group / SimpleGrid / Container / Center — 余白と並びをそろえるレイアウトの基本部品
 *
 * 設計参考: Chakra UI Stack・HStack・SimpleGrid・Container・Center, Mantine Stack・Group・SimpleGrid, Material UI Stack・Container
 * - Stack は縦、Group は横（はみ出したら折り返し）に、gap をそろえて並べる
 * - SimpleGrid は列数（cols）か、カードの最小幅（minChildWidth）から自動で列数が決まるグリッド
 * - Container は最大幅と左右の余白をそろえる。Center は中身を縦横中央に置く
 * - as で要素を変えられる（ul / section など）。Tailwind の動的クラスは使わず style で指定するので、
 *   どんな値でも Tailwind の content 走査に依存しない
 * - divider で子の間に区切り線を入れる（Stack のみ）
 */

import { Children, CSSProperties, ElementType, Fragment, ReactNode } from "react";

type Space = number | string;
const toCss = (v: Space | undefined) => (v === undefined ? undefined : typeof v === "number" ? `${v * 0.25}rem` : v);

interface BaseProps {
  children?: ReactNode;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
}

const ALIGN = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch", baseline: "baseline" } as const;
const JUSTIFY = { start: "flex-start", center: "center", end: "flex-end", between: "space-between", around: "space-around", evenly: "space-evenly" } as const;

interface StackProps extends BaseProps {
  /** Tailwind と同じ単位（1 = 0.25rem）か CSS の値 */
  gap?: Space;
  align?: keyof typeof ALIGN;
  justify?: keyof typeof JUSTIFY;
  divider?: boolean;
}

export function Stack({ children, as: As = "div", gap = 4, align = "stretch", justify = "start", divider = false, className = "", style }: StackProps) {
  const items = Children.toArray(children);
  // ul / ol の直下に置けるのは li だけなので、区切りも li にする
  const listParent = As === "ul" || As === "ol";
  return (
    <As className={className} style={{ display: "flex", flexDirection: "column", gap: toCss(gap), alignItems: ALIGN[align], justifyContent: JUSTIFY[justify], ...style }}>
      {divider
        ? items.map((child, i) => (
            <Fragment key={i}>
              {i > 0 && (listParent ? <li role="separator" aria-hidden className="h-px list-none bg-slate-200" /> : <hr aria-hidden className="border-slate-200" />)}
              {child}
            </Fragment>
          ))
        : children}
    </As>
  );
}

interface GroupProps extends BaseProps {
  gap?: Space;
  align?: keyof typeof ALIGN;
  justify?: keyof typeof JUSTIFY;
  wrap?: boolean;
  /** 子を同じ幅に広げる */
  grow?: boolean;
}

export function Group({ children, as: As = "div", gap = 3, align = "center", justify = "start", wrap = true, grow = false, className = "", style }: GroupProps) {
  return (
    <As className={[grow ? "[&>*]:min-w-0 [&>*]:flex-1" : "", className].join(" ")} style={{ display: "flex", flexDirection: "row", flexWrap: wrap ? "wrap" : "nowrap", gap: toCss(gap), alignItems: ALIGN[align], justifyContent: JUSTIFY[justify], ...style }}>
      {children}
    </As>
  );
}

interface SimpleGridProps extends BaseProps {
  /** 固定の列数 */
  cols?: number;
  /** 子の最小幅（指定すると幅に応じて列数が自動で変わる） */
  minChildWidth?: string;
  gap?: Space;
}

/** grid-template-columns の値 */
export function gridColumns(cols?: number, minChildWidth?: string): string {
  if (minChildWidth) return `repeat(auto-fill, minmax(min(${minChildWidth}, 100%), 1fr))`;
  return `repeat(${Math.max(1, Math.floor(cols ?? 1))}, minmax(0, 1fr))`;
}

export function SimpleGrid({ children, as: As = "div", cols, minChildWidth, gap = 4, className = "", style }: SimpleGridProps) {
  return (
    <As className={className} style={{ display: "grid", gridTemplateColumns: gridColumns(cols, minChildWidth), gap: toCss(gap), ...style }}>
      {children}
    </As>
  );
}

const SIZES = { sm: "40rem", md: "48rem", lg: "64rem", xl: "80rem", full: "100%" } as const;

export function Container({ children, as: As = "div", size = "lg", className = "", style }: BaseProps & { size?: keyof typeof SIZES }) {
  return (
    <As className={["mx-auto w-full px-4 sm:px-6", className].join(" ")} style={{ maxWidth: SIZES[size], ...style }}>
      {children}
    </As>
  );
}

export function Center({ children, as: As = "div", inline = false, className = "", style }: BaseProps & { inline?: boolean }) {
  return (
    <As className={className} style={{ display: inline ? "inline-flex" : "flex", alignItems: "center", justifyContent: "center", ...style }}>
      {children}
    </As>
  );
}
