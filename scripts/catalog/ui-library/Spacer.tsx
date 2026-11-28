/**
 * Spacer / Bleed / AbsoluteCenter / Wrap — 余白を空ける・親の余白をはみ出す・親の中央に重ねる・折り返して並べる
 *
 * 設計参考: Mantine Space, HeroUI Spacer, Chakra UI Spacer・Bleed・AbsoluteCenter・Wrap
 * - Spacer は x / y を指定すれば固定の空き（1 = 0.25rem）、指定しなければ flex の残りを埋める（右寄せに便利）
 * - Bleed は負のマージンで親の padding を打ち消し、画像や区切りをカードの端まで広げる（"full" は画面幅いっぱい）
 * - AbsoluteCenter は position: relative の親の中央（または横だけ・縦だけ）に重ねる
 * - Wrap は間隔をそろえて折り返す横並び（タグ・ボタン群）。いずれも装飾だけの Spacer は aria-hidden
 */

import { CSSProperties, ElementType, HTMLAttributes, ReactNode } from "react";

export type SpaceValue = number | string;

/** 数値は Tailwind と同じ単位（1 = 0.25rem）、文字列はそのまま CSS の長さ */
export const toLength = (v: SpaceValue | undefined): string | undefined =>
  v === undefined ? undefined : typeof v === "number" ? `${v * 0.25}rem` : v;

export interface SpacerProps {
  x?: SpaceValue;
  y?: SpaceValue;
  className?: string;
}

/** Spacer のスタイル（x / y が無ければ残りを埋める） */
export function spacerStyle({
  x,
  y,
}: {
  x?: SpaceValue;
  y?: SpaceValue;
}): CSSProperties {
  if (x === undefined && y === undefined)
    return { flex: "1 1 0%", alignSelf: "stretch", justifySelf: "stretch" };
  return {
    display: x !== undefined && y === undefined ? "inline-block" : "block",
    width: toLength(x),
    height: toLength(y),
    flexShrink: 0,
  };
}

export function Spacer({ x, y, className }: SpacerProps) {
  return (
    <span
      aria-hidden="true"
      data-spacer=""
      className={className}
      style={spacerStyle({ x, y })}
    />
  );
}

export interface BleedValues {
  inline?: SpaceValue | "full";
  block?: SpaceValue;
  inlineStart?: SpaceValue;
  inlineEnd?: SpaceValue;
  blockStart?: SpaceValue;
  blockEnd?: SpaceValue;
}

const neg = (v: SpaceValue | undefined) => {
  const len = toLength(v);
  return len === undefined ? undefined : `calc(${len} * -1)`;
};

/** はみ出し用の負のマージン */
export function bleedStyle(v: BleedValues): CSSProperties {
  if (v.inline === "full") {
    return {
      marginInline: "calc(50% - 50vw)",
      marginBlockStart: neg(v.blockStart ?? v.block),
      marginBlockEnd: neg(v.blockEnd ?? v.block),
    };
  }
  return {
    marginInlineStart: neg(v.inlineStart ?? v.inline),
    marginInlineEnd: neg(v.inlineEnd ?? v.inline),
    marginBlockStart: neg(v.blockStart ?? v.block),
    marginBlockEnd: neg(v.blockEnd ?? v.block),
  };
}

export interface BleedProps extends BleedValues, HTMLAttributes<HTMLElement> {
  as?: ElementType;
  children?: ReactNode;
}

export function Bleed({
  as: Tag = "div",
  inline,
  block,
  inlineStart,
  inlineEnd,
  blockStart,
  blockEnd,
  style,
  children,
  ...rest
}: BleedProps) {
  return (
    <Tag
      {...rest}
      style={{
        ...bleedStyle({
          inline,
          block,
          inlineStart,
          inlineEnd,
          blockStart,
          blockEnd,
        }),
        ...style,
      }}
    >
      {children}
    </Tag>
  );
}

export type CenterAxis = "both" | "horizontal" | "vertical";

export function absoluteCenterStyle(axis: CenterAxis = "both"): CSSProperties {
  const h = axis !== "vertical";
  const v = axis !== "horizontal";
  return {
    position: "absolute",
    left: h ? "50%" : undefined,
    top: v ? "50%" : undefined,
    transform: `translate(${h ? "-50%" : "0"}, ${v ? "-50%" : "0"})`,
  };
}

export interface AbsoluteCenterProps extends HTMLAttributes<HTMLElement> {
  axis?: CenterAxis;
  as?: ElementType;
  children?: ReactNode;
}

export function AbsoluteCenter({
  axis = "both",
  as: Tag = "div",
  style,
  children,
  ...rest
}: AbsoluteCenterProps) {
  return (
    <Tag {...rest} style={{ ...absoluteCenterStyle(axis), ...style }}>
      {children}
    </Tag>
  );
}

export interface WrapProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  gap?: SpaceValue;
  rowGap?: SpaceValue;
  columnGap?: SpaceValue;
  justify?: CSSProperties["justifyContent"];
  align?: CSSProperties["alignItems"];
  children?: ReactNode;
}

export function Wrap({
  as: Tag = "div",
  gap = 2,
  rowGap,
  columnGap,
  justify,
  align,
  style,
  children,
  ...rest
}: WrapProps) {
  return (
    <Tag
      {...rest}
      style={{
        display: "flex",
        flexWrap: "wrap",
        rowGap: toLength(rowGap ?? gap),
        columnGap: toLength(columnGap ?? gap),
        justifyContent: justify,
        alignItems: align,
        ...style,
      }}
    >
      {children}
    </Tag>
  );
}
