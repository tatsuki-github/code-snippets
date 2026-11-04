/**
 * Card — シャドウ / ボーダー / 背景色 の3スタイルバリエーション
 *
 * 設計原則（Refactoring UI）:
 * - カテゴリ（Tertiary）→ タイトル（Primary）→ 説明（Secondary）の視覚的階層
 * - 画像付き: object-fit: cover で UGC 対応
 * - シャドウはエレベーションシステムに沿う（sm/md/lg）
 */

import { HTMLAttributes, ReactNode } from "react";

type CardVariant = "shadow" | "border" | "filled";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  hover?: boolean;
}

interface CardImageProps {
  src: string;
  alt: string;
  aspectRatio?: "video" | "square" | "wide";
}

interface CardHeaderProps {
  category?: string;
  title: string;
  subtitle?: string;
}

interface CardBodyProps {
  children: ReactNode;
}

interface CardFooterProps {
  children: ReactNode;
  align?: "start" | "end" | "between";
}

const variantClasses: Record<CardVariant, string> = {
  shadow:
    "bg-white shadow-md hover:shadow-lg transition-shadow duration-200",
  border:
    "bg-white border border-slate-200",
  filled:
    "bg-slate-50 border border-slate-100",
};

const aspectClasses = {
  video: "aspect-video",
  square: "aspect-square",
  wide: "aspect-[21/9]",
};

export function Card({
  variant = "shadow",
  hover = false,
  children,
  className = "",
  ...props
}: CardProps) {
  return (
    <div
      className={[
        "rounded-xl overflow-hidden",
        variantClasses[variant],
        hover ? "cursor-pointer transition-transform hover:-translate-y-0.5" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}

Card.Image = function CardImage({
  src,
  alt,
  aspectRatio = "video",
}: CardImageProps) {
  return (
    <div className={`${aspectClasses[aspectRatio]} overflow-hidden`}>
      <img
        src={src}
        alt={alt}
        className="w-full h-full object-cover"
        style={{ boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.08)" }}
      />
    </div>
  );
};

Card.Header = function CardHeader({
  category,
  title,
  subtitle,
}: CardHeaderProps) {
  return (
    <div className="px-6 pt-5 pb-2">
      {category && (
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
          {category}
        </p>
      )}
      <h3 className="text-lg font-semibold text-slate-900 leading-snug">
        {title}
      </h3>
      {subtitle && (
        <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      )}
    </div>
  );
};

Card.Body = function CardBody({ children }: CardBodyProps) {
  return (
    <div className="px-6 py-3 text-sm text-slate-600 leading-relaxed">
      {children}
    </div>
  );
};

Card.Footer = function CardFooter({
  children,
  align = "end",
}: CardFooterProps) {
  const alignClasses = {
    start: "justify-start",
    end: "justify-end",
    between: "justify-between",
  };

  return (
    <div
      className={`px-6 py-4 border-t border-slate-100 flex items-center gap-3 ${alignClasses[align]}`}
    >
      {children}
    </div>
  );
};

// 使用例:
// <Card variant="shadow" hover>
//   <Card.Image src="/photo.jpg" alt="記事画像" />
//   <Card.Header category="技術" title="TypeScriptの型設計" subtitle="2026-03-01" />
//   <Card.Body>タグ付きユニオンを使って...</Card.Body>
//   <Card.Footer>
//     <Button variant="tertiary" size="sm">詳細</Button>
//     <Button variant="primary" size="sm">読む</Button>
//   </Card.Footer>
// </Card>
