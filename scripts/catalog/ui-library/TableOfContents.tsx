/**
 * TableOfContents — 見出しへのリンク一覧と、スクロール位置に連動した現在地表示（スクロールスパイ）
 *
 * 設計参考: Ant Design Anchor, Mantine TableOfContents
 * - useScrollSpy(ids, offset) が「画面上端 + offset を通り過ぎた最後の見出し」を返す
 * - ページ末尾まで来たら最後の見出しを現在地にする（短い最終節が選ばれない問題を防ぐ）
 * - クリックでスムーズスクロール（prefers-reduced-motion なら即時）し、URL のハッシュも更新する
 * - 固定ヘッダーの高さを offset で指定できる。scroll は requestAnimationFrame で間引く
 */

import { MouseEvent, useEffect, useState } from "react";

export interface TocItem {
  id: string;
  label: string;
  /** 2 = h2, 3 = h3 … インデントに使う */
  level?: number;
}

/**
 * 見出しの上端位置（ビューポート基準）から現在地の index を返す。
 * どれも offset を通り過ぎていなければ -1、atBottom なら最後の index。
 */
export function activeIndex(tops: number[], offset: number, atBottom = false): number {
  if (tops.length === 0) return -1;
  if (atBottom) return tops.length - 1;
  let found = -1;
  tops.forEach((top, i) => {
    if (top - offset <= 1) found = i;
  });
  return found;
}

export function useScrollSpy(ids: string[], offset = 0): string | null {
  const [active, setActive] = useState<string | null>(null);
  const key = ids.join("|");
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const els = ids.map((id) => document.getElementById(id));
      const tops = els.map((el) => (el ? el.getBoundingClientRect().top : Number.POSITIVE_INFINITY));
      const doc = document.documentElement;
      const atBottom = doc.scrollHeight > doc.clientHeight && Math.ceil(window.scrollY + window.innerHeight) >= doc.scrollHeight - 2;
      const i = activeIndex(tops, offset, atBottom);
      setActive(i >= 0 ? ids[i] : null);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, offset]);
  return active;
}

interface TableOfContentsProps {
  items: TocItem[];
  /** 固定ヘッダーの高さなど（px） */
  offset?: number;
  title?: string;
  className?: string;
}

export function TableOfContents({ items, offset = 0, title = "目次", className = "" }: TableOfContentsProps) {
  const active = useScrollSpy(
    items.map((i) => i.id),
    offset + 8
  );
  const minLevel = Math.min(...items.map((i) => i.level ?? 2));

  function onClick(e: MouseEvent<HTMLAnchorElement>, id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: reduce ? "auto" : "smooth" });
    history.replaceState(null, "", `#${id}`);
    // 読み上げ・キーボード利用者のためにフォーカスも移す
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }

  return (
    <nav aria-label={title} className={["text-sm", className].join(" ")}>
      <p className="mb-2 font-semibold text-slate-900">{title}</p>
      <ul className="space-y-1 border-l border-slate-200">
        {items.map((item) => {
          const isActive = item.id === active;
          return (
            <li key={item.id} style={{ paddingLeft: `${((item.level ?? 2) - minLevel) * 0.75}rem` }}>
              <a
                href={`#${item.id}`}
                aria-current={isActive ? "location" : undefined}
                onClick={(e) => onClick(e, item.id)}
                className={[
                  "-ml-px block border-l-2 py-0.5 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                  isActive ? "border-blue-600 font-medium text-blue-700" : "border-transparent text-slate-600 hover:border-slate-400 hover:text-slate-900",
                ].join(" ")}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
