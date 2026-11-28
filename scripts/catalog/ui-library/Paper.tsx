/**
 * Paper — 影の段階・枠線・角丸・余白を選べる「面」（カード・パネル・ポップアップの土台）
 *
 * 設計参考: Material UI Paper, Mantine Paper, HeroUI Surface
 * - shadow は none / xs / sm / md / lg / xl の 6 段階（MUI の elevation 0〜24 を数値で渡しても近い段階に丸める）
 * - variant="outlined" で影の代わりに枠線、withBorder で影と枠線の併用。radius・padding も段階で選ぶ
 * - tone で面の色（white / muted / tinted）。dark: 用のクラスも持つ
 * - as で section / article などに変えられる。中身の意味づけ（見出し・role）は使う側で行う
 */

import { ElementType, HTMLAttributes, ReactNode } from "react";

export type PaperShadow = "none" | "xs" | "sm" | "md" | "lg" | "xl";
const SHADOWS: PaperShadow[] = ["none", "xs", "sm", "md", "lg", "xl"];

const SHADOW_CLASS: Record<PaperShadow, string> = {
  none: "shadow-none",
  xs: "shadow-sm",
  sm: "shadow",
  md: "shadow-md",
  lg: "shadow-lg",
  xl: "shadow-xl",
};
const RADIUS = {
  none: "rounded-none",
  sm: "rounded",
  md: "rounded-lg",
  lg: "rounded-xl",
  xl: "rounded-2xl",
} as const;
const PADDING = {
  none: "p-0",
  xs: "p-2",
  sm: "p-3",
  md: "p-4",
  lg: "p-6",
  xl: "p-8",
} as const;
const TONE = {
  white: "bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-100",
  muted: "bg-slate-50 text-slate-800 dark:bg-slate-800 dark:text-slate-100",
  tinted: "bg-indigo-50 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-50",
} as const;

/** MUI 風の elevation（0〜24）を 6 段階に丸める */
export function shadowFromElevation(elevation: number): PaperShadow {
  if (elevation <= 0) return "none";
  const steps = [1, 2, 4, 8, 16];
  const i = steps.findIndex((s) => elevation <= s);
  return SHADOWS[(i === -1 ? steps.length - 1 : i) + 1];
}

export interface PaperOptions {
  shadow?: PaperShadow | number;
  variant?: "elevation" | "outlined";
  withBorder?: boolean;
  radius?: keyof typeof RADIUS;
  padding?: keyof typeof PADDING;
  tone?: keyof typeof TONE;
}

/** Paper のクラス */
export function paperClasses({
  shadow = "sm",
  variant = "elevation",
  withBorder = false,
  radius = "md",
  padding = "md",
  tone = "white",
}: PaperOptions = {}): string {
  const level =
    typeof shadow === "number" ? shadowFromElevation(shadow) : shadow;
  const outlined = variant === "outlined";
  return [
    TONE[tone],
    RADIUS[radius],
    PADDING[padding],
    outlined ? "shadow-none" : SHADOW_CLASS[level],
    outlined || withBorder
      ? "border border-slate-200 dark:border-slate-700"
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export interface PaperProps extends PaperOptions, HTMLAttributes<HTMLElement> {
  as?: ElementType;
  children?: ReactNode;
}

export function Paper({
  as: Tag = "div",
  shadow,
  variant,
  withBorder,
  radius,
  padding,
  tone,
  className = "",
  children,
  ...rest
}: PaperProps) {
  return (
    <Tag
      className={`${paperClasses({ shadow, variant, withBorder, radius, padding, tone })} ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}
