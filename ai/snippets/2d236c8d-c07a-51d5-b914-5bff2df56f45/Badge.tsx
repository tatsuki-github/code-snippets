/**
 * Badge — ステータス / カテゴリ表示用の小さなラベル
 *
 * 設計原則（Refactoring UI）:
 * - セマンティックカラー（Supporting カラー）を使用
 * - 色 + テキストで情報を伝える（色だけに依存しない）
 * - pill / rounded の2種類
 */

import { ReactNode } from "react";

type BadgeVariant =
  | "gray"
  | "blue"
  | "green"
  | "yellow"
  | "red"
  | "purple"
  | "teal";
type BadgeSize = "sm" | "md";
type BadgeShape = "rounded" | "pill";

interface BadgeProps {
  variant?: BadgeVariant;
  size?: BadgeSize;
  shape?: BadgeShape;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  gray: "bg-slate-100 text-slate-700",
  blue: "bg-blue-100 text-blue-700",
  green: "bg-green-100 text-green-700",
  yellow: "bg-yellow-100 text-yellow-800",
  red: "bg-red-100 text-red-700",
  purple: "bg-purple-100 text-purple-700",
  teal: "bg-teal-100 text-teal-700",
};

const dotColors: Record<BadgeVariant, string> = {
  gray: "bg-slate-500",
  blue: "bg-blue-500",
  green: "bg-green-500",
  yellow: "bg-yellow-500",
  red: "bg-red-500",
  purple: "bg-purple-500",
  teal: "bg-teal-500",
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: "text-xs px-2 py-0.5",
  md: "text-sm px-2.5 py-1",
};

const shapeClasses: Record<BadgeShape, string> = {
  rounded: "rounded",
  pill: "rounded-full",
};

export function Badge({
  variant = "gray",
  size = "sm",
  shape = "pill",
  dot = false,
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 font-medium",
        variantClasses[variant],
        sizeClasses[size],
        shapeClasses[shape],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full flex-shrink-0 ${dotColors[variant]}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

// 使用例:
// <Badge variant="green" dot>公開中</Badge>
// <Badge variant="yellow" size="md">レビュー待ち</Badge>
// <Badge variant="red" shape="rounded">エラー</Badge>
