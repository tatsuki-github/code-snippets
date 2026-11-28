/**
 * ThemeIcon — 色付きの枠（丸・角丸）にアイコンを入れて、機能一覧や通知の先頭を目立たせる
 *
 * 設計参考: Mantine ThemeIcon
 * - variant: filled（塗り）/ light（薄い塗り）/ outline（枠線）/ gradient（2 色のグラデーション）/ white
 * - color は 6 色、size は xs〜xl（中の SVG も合わせて拡縮）、radius は sm〜full
 * - 既定は装飾として aria-hidden。意味を持たせたいときは label を渡すと role="img" と名前が付く
 * - グラデーションは from / to / deg で指定し、inline style で描く（Tailwind の動的クラスに頼らない）
 */

import { CSSProperties, ReactNode } from "react";

export type ThemeIconVariant =
  "filled" | "light" | "outline" | "gradient" | "white";
export type ThemeIconColor =
  "indigo" | "sky" | "emerald" | "amber" | "rose" | "slate";

const PALETTE: Record<
  ThemeIconColor,
  { solid: string; soft: string; text: string }
> = {
  indigo: { solid: "#4f46e5", soft: "#eef2ff", text: "#4338ca" },
  sky: { solid: "#0284c7", soft: "#e0f2fe", text: "#0369a1" },
  emerald: { solid: "#059669", soft: "#d1fae5", text: "#047857" },
  amber: { solid: "#d97706", soft: "#fef3c7", text: "#b45309" },
  rose: { solid: "#e11d48", soft: "#ffe4e6", text: "#be123c" },
  slate: { solid: "#475569", soft: "#f1f5f9", text: "#334155" },
};

export interface GradientSpec {
  from: string;
  to: string;
  deg?: number;
}

/** variant と色から見た目のスタイル */
export function themeIconStyle(
  variant: ThemeIconVariant,
  color: ThemeIconColor = "indigo",
  gradient: GradientSpec = { from: "#6366f1", to: "#06b6d4", deg: 45 },
): CSSProperties {
  const p = PALETTE[color];
  switch (variant) {
    case "filled":
      return { background: p.solid, color: "#fff" };
    case "light":
      return { background: p.soft, color: p.text };
    case "outline":
      return {
        background: "transparent",
        color: p.text,
        boxShadow: `inset 0 0 0 1px ${p.solid}`,
      };
    case "white":
      return {
        background: "#fff",
        color: p.text,
        boxShadow: "0 1px 2px rgb(0 0 0 / 0.08)",
      };
    case "gradient":
      return {
        backgroundImage: `linear-gradient(${gradient.deg ?? 45}deg, ${gradient.from}, ${gradient.to})`,
        color: "#fff",
      };
  }
}

const SIZE = {
  xs: "size-5 [&_svg]:size-3",
  sm: "size-7 [&_svg]:size-4",
  md: "size-9 [&_svg]:size-5",
  lg: "size-11 [&_svg]:size-6",
  xl: "size-14 [&_svg]:size-8",
} as const;
const RADIUS = {
  sm: "rounded",
  md: "rounded-md",
  lg: "rounded-xl",
  full: "rounded-full",
} as const;

export interface ThemeIconProps {
  children: ReactNode;
  variant?: ThemeIconVariant;
  color?: ThemeIconColor;
  gradient?: GradientSpec;
  size?: keyof typeof SIZE;
  radius?: keyof typeof RADIUS;
  /** 意味のあるアイコンなら名前を付ける */
  label?: string;
  className?: string;
}

export function ThemeIcon({
  children,
  variant = "filled",
  color = "indigo",
  gradient,
  size = "md",
  radius = "md",
  label,
  className = "",
}: ThemeIconProps) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-variant={variant}
      className={`inline-flex shrink-0 items-center justify-center [&_svg]:pointer-events-none ${SIZE[size]} ${RADIUS[radius]} ${className}`}
      style={themeIconStyle(variant, color, gradient)}
    >
      {children}
    </span>
  );
}
