/**
 * Typography — 見出し・本文・引用・インラインコード・マーカー・外部リンクの文字組みをそろえる部品
 *
 * 設計参考: Material UI Typography, Ant Design Typography, Mantine Title・Text・Blockquote・Code・Mark, Chakra UI Heading・Text
 * - Heading は「見た目の大きさ（size）」と「文書構造の階層（level = h1〜h6）」を分けて指定できる
 *   （カードの中の見出しを h3 のまま大きく見せる、など）
 * - Text は tone（muted / danger など）・size・truncate（1 行省略）・lineClamp（n 行省略）
 * - TextLink は外部リンク（http で始まる・別ドメイン）を自動判定し、新しいタブで開く表示と rel を付ける
 * - 和文向けに行間を広め（leading-relaxed）にし、見出しは palt（詰め組み）を有効にする
 */

import { ElementType, AnchorHTMLAttributes, ReactNode } from "react";

const HEADING_SIZE = { xs: "text-sm", sm: "text-base", md: "text-lg", lg: "text-xl", xl: "text-2xl", "2xl": "text-3xl", "3xl": "text-4xl" } as const;
const DEFAULT_SIZE: Record<number, keyof typeof HEADING_SIZE> = { 1: "2xl", 2: "xl", 3: "lg", 4: "md", 5: "sm", 6: "xs" };

interface HeadingProps {
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  size?: keyof typeof HEADING_SIZE;
  children: ReactNode;
  id?: string;
  className?: string;
}

export function Heading({ level = 2, size, children, id, className = "" }: HeadingProps) {
  const Tag = `h${level}` as ElementType;
  return (
    <Tag id={id} className={["font-bold tracking-tight text-slate-900 [font-feature-settings:'palt']", HEADING_SIZE[size ?? DEFAULT_SIZE[level]], className].join(" ")}>
      {children}
    </Tag>
  );
}

const TONE = { default: "text-slate-700", muted: "text-slate-500", strong: "text-slate-900", success: "text-emerald-700", warning: "text-amber-700", danger: "text-red-700" } as const;
const TEXT_SIZE = { xs: "text-xs", sm: "text-sm", md: "text-base", lg: "text-lg" } as const;

interface TextProps {
  children: ReactNode;
  as?: ElementType;
  tone?: keyof typeof TONE;
  size?: keyof typeof TEXT_SIZE;
  weight?: "normal" | "medium" | "bold";
  truncate?: boolean;
  lineClamp?: number;
  className?: string;
}

export function Text({ children, as: As = "p", tone = "default", size = "md", weight = "normal", truncate = false, lineClamp, className = "" }: TextProps) {
  return (
    <As
      className={["leading-relaxed", TONE[tone], TEXT_SIZE[size], { normal: "font-normal", medium: "font-medium", bold: "font-bold" }[weight], truncate ? "truncate" : "", className].join(" ")}
      style={lineClamp ? { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lineClamp, overflow: "hidden" } : undefined}
    >
      {children}
    </As>
  );
}

export function Blockquote({ children, cite, className = "" }: { children: ReactNode; cite?: ReactNode; className?: string }) {
  return (
    <figure className={["border-l-4 border-slate-300 bg-slate-50 py-3 pl-4 pr-3", className].join(" ")}>
      <blockquote className="leading-relaxed text-slate-700">{children}</blockquote>
      {cite && <figcaption className="mt-2 text-sm text-slate-500">— {cite}</figcaption>}
    </figure>
  );
}

export function InlineCode({ children }: { children: ReactNode }) {
  return <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.875em] text-slate-800">{children}</code>;
}

export function Mark({ children }: { children: ReactNode }) {
  return <mark className="rounded-sm bg-yellow-200 px-0.5 text-inherit">{children}</mark>;
}

/** 別のオリジンへのリンクか（相対パス・同じオリジンは false） */
export function isExternal(href: string, origin?: string): boolean {
  if (!/^[a-z][a-z\d+.-]*:/i.test(href) && !href.startsWith("//")) return false;
  if (!/^(https?:)?\/\//i.test(href)) return false; // mailto: / tel: は外部扱いにしない
  try {
    const base = origin ?? (typeof location !== "undefined" ? location.origin : "http://localhost");
    return new URL(href, base).origin !== new URL(base).origin;
  } catch {
    return false;
  }
}

export function TextLink({ href = "", children, className = "", ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const external = isExternal(href);
  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className={["text-blue-700 underline decoration-blue-300 underline-offset-2 hover:decoration-blue-700", className].join(" ")}
      {...rest}
    >
      {children}
      {external && (
        <>
          <span aria-hidden className="ml-0.5 inline-block text-[0.8em]">
            ↗
          </span>
          <span className="sr-only">（新しいタブで開きます）</span>
        </>
      )}
    </a>
  );
}
