/**
 * LinkBox / LinkOverlay — カード全体を 1 つのリンクとして押せるようにしつつ、中のボタンや別リンクも押せるようにする
 *
 * 設計参考: Chakra UI LinkBox・LinkOverlay, Inclusive Components「Cards」
 * - カード全体を <a> で包むと読み上げが長くなり、中のボタンも置けない。代わりに見出しの中のリンク（LinkOverlay）の ::before を
 *   カード全面に広げて「押せる範囲」だけを広げる
 * - LinkBox の中の他のリンク・ボタン・入力欄は z-index で重なりの上に出すので、それぞれ普通に押せる
 * - 読み上げ上のリンク名は見出しの文字だけになる（カード全体の文章を読ませない）
 * - キーボードでリンクにフォーカスしたときは、カード全体に輪郭を出す（:has(:focus-visible)）
 */

import {
  AnchorHTMLAttributes,
  ElementType,
  HTMLAttributes,
  ReactNode,
} from "react";

/** LinkBox の中で、重ねの上に出す要素のセレクター */
export const LINKBOX_RAISED =
  "a[href]:not([data-link-overlay]), button, input, select, textarea, [data-linkbox-raise]";

const STYLE = `[data-linkbox] :is(${LINKBOX_RAISED}){position:relative;z-index:1}
[data-link-overlay]::before{content:"";position:absolute;inset:0;z-index:0;border-radius:inherit}
[data-linkbox]:has([data-link-overlay]:focus-visible){outline:2px solid #6366f1;outline-offset:2px}`;

export interface LinkBoxProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  children?: ReactNode;
}

export function LinkBox({
  as: Tag = "div",
  className = "",
  children,
  ...rest
}: LinkBoxProps) {
  return (
    <Tag data-linkbox="" className={`relative ${className}`} {...rest}>
      <style>{STYLE}</style>
      {children}
    </Tag>
  );
}

export interface LinkOverlayProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  children?: ReactNode;
  /** 別タブで開く（rel も付ける） */
  isExternal?: boolean;
}

export function LinkOverlay({
  isExternal = false,
  className = "",
  children,
  target,
  rel,
  ...rest
}: LinkOverlayProps) {
  return (
    <a
      data-link-overlay=""
      target={isExternal ? "_blank" : target}
      rel={isExternal ? "noopener noreferrer" : rel}
      className={`static outline-none focus-visible:underline ${className}`}
      {...rest}
    >
      {children}
    </a>
  );
}
