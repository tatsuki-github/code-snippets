/**
 * BackToTop — 一定量スクロールしたら出る「ページの先頭へ」ボタン
 *
 * 設計参考: Material UI の Back to top（useScrollTrigger）, Vuetify v-fab + v-scroll
 * - threshold px を超えたら表示。スクロールイベントは rAF で間引く。target でスクロールする要素を指定できる（既定は window）
 * - prefers-reduced-motion のときは瞬時に移動。移動後はページ先頭（focusTarget があればそこ）へフォーカスを移す
 */

import { RefObject, useEffect, useState } from "react";

interface BackToTopProps {
  threshold?: number;
  /** スクロールする要素（既定は window） */
  target?: RefObject<HTMLElement | null>;
  /** 移動後にフォーカスする要素の id（例: メインの見出し）。無ければ body */
  focusTarget?: string;
  label?: string;
  className?: string;
}

export function BackToTop({ threshold = 400, target, focusTarget, label = "ページの先頭へ戻る", className = "" }: BackToTopProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = target?.current;
    const source: HTMLElement | Window = el ?? window;
    let frame = 0;
    const read = () => (el ? el.scrollTop : window.scrollY);
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setVisible(read() > threshold));
    };
    setVisible(read() > threshold);
    source.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      source.removeEventListener("scroll", onScroll);
    };
  }, [target, threshold]);

  const goTop = () => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = reduce ? "auto" : "smooth";
    const el = target?.current;
    if (el) el.scrollTo({ top: 0, behavior });
    else window.scrollTo({ top: 0, behavior });
    const focus = (focusTarget && document.getElementById(focusTarget)) || null;
    if (focus) {
      if (!focus.hasAttribute("tabindex")) focus.setAttribute("tabindex", "-1");
      focus.focus({ preventScroll: true });
    }
  };

  return (
    <button
      type="button"
      onClick={goTop}
      aria-label={label}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className={`fixed bottom-6 right-6 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
      } ${className}`}
    >
      <span aria-hidden>↑</span>
    </button>
  );
}
