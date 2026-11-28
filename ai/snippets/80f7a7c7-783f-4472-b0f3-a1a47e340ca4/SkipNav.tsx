/**
 * SkipNavLink / SkipNavContent — キーボード利用者がヘッダーやメニューを飛ばして本文へ移るリンク
 *
 * 設計参考: Chakra UI Skip Nav, WCAG 2.4.1（ブロックスキップ）
 * - SkipNavLink はページ先頭に置く。普段は隠れていて、Tab でフォーカスしたときだけ左上に現れる
 * - 押すと SkipNavContent（tabIndex=-1）へフォーカスを移し、スクロールする（# リンクだけではフォーカスが移らない環境に対応）
 * - 本文が main なら SkipNavContent を as="main" にして、そのまま主要領域として使える
 * - id は両方で同じ値（既定 "skip-nav-content"）を使う。複数置くときは id を変える
 */

import {
  AnchorHTMLAttributes,
  ElementType,
  HTMLAttributes,
  MouseEvent,
  ReactNode,
} from "react";

export const DEFAULT_SKIP_ID = "skip-nav-content";

/** 飛び先へフォーカスを移す（見つからなければ false） */
export function focusSkipTarget(id: string): boolean {
  if (typeof document === "undefined") return false;
  const el = document.getElementById(id);
  if (!el) return false;
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
  el.scrollIntoView?.({ block: "start" });
  return true;
}

export interface SkipNavLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  contentId?: string;
  children?: ReactNode;
}

export function SkipNavLink({
  contentId = DEFAULT_SKIP_ID,
  children = "本文へスキップ",
  className = "",
  onClick,
  ...rest
}: SkipNavLinkProps) {
  return (
    <a
      href={`#${contentId}`}
      {...rest}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (focusSkipTarget(contentId)) e.preventDefault();
      }}
      className={`sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[1000] focus:rounded-md focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 ${className}`}
    >
      {children}
    </a>
  );
}

export interface SkipNavContentProps extends HTMLAttributes<HTMLElement> {
  id?: string;
  as?: ElementType;
  children?: ReactNode;
}

export function SkipNavContent({
  id = DEFAULT_SKIP_ID,
  as: Tag = "div",
  className = "",
  children,
  ...rest
}: SkipNavContentProps) {
  return (
    <Tag
      id={id}
      tabIndex={-1}
      className={`outline-none ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}
