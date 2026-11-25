/**
 * SlideGroup — 横にはみ出す要素（チップ・タブ・カード）を左右ボタンでスクロールする横並びグループ
 *
 * 設計参考: Vuetify v-slide-group, Material UI Tabs(variant="scrollable")
 * - はみ出していない間は矢印を出さない。端まで来た側の矢印は無効にする
 * - 矢印 1 回で表示幅の 80% だけスクロール（prefers-reduced-motion なら即時）
 * - 幅の変化は ResizeObserver、位置の変化は scroll イベントで追う
 * - 中の要素にフォーカスが入ったら見える位置までスクロールする（キーボード操作で隠れない）
 * - 矢印はマウス向けの補助なので Tab 順から外す（キーボードは中の要素を Tab で移動すれば足りる）
 */

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";

interface SlideGroupProps {
  children: ReactNode;
  "aria-label"?: string;
  /** 1 回のスクロール量（表示幅に対する割合） */
  step?: number;
  className?: string;
}

/** スクロール位置から左右の矢印を出すか・押せるかを決める */
export function arrowState(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  const overflow = scrollWidth - clientWidth > 1;
  return { overflow, canPrev: overflow && scrollLeft > 1, canNext: overflow && scrollLeft + clientWidth < scrollWidth - 1 };
}

export function SlideGroup({ children, "aria-label": ariaLabel, step = 0.8, className = "" }: SlideGroupProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ overflow: false, canPrev: false, canNext: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next = arrowState(el.scrollLeft, el.clientWidth, el.scrollWidth);
    setState((cur) => (cur.overflow === next.overflow && cur.canPrev === next.canPrev && cur.canNext === next.canNext ? cur : next));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", measure);
      ro?.disconnect();
    };
  }, [measure]);

  function scrollBy(dir: 1 | -1) {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * step, behavior: reduce ? "auto" : "smooth" });
  }

  function onFocus(e: React.FocusEvent) {
    (e.target as HTMLElement).scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  const arrow = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div role="group" aria-label={ariaLabel} className={["flex items-center gap-1", className].join(" ")}>
      {state.overflow && (
        <button type="button" tabIndex={-1} aria-label="前へスクロール" disabled={!state.canPrev} onClick={() => scrollBy(-1)} className={arrow}>
          ‹
        </button>
      )}
      <div ref={ref} onFocus={onFocus} className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex w-max gap-2 py-1">{children}</div>
      </div>
      {state.overflow && (
        <button type="button" tabIndex={-1} aria-label="次へスクロール" disabled={!state.canNext} onClick={() => scrollBy(1)} className={arrow}>
          ›
        </button>
      )}
    </div>
  );
}
