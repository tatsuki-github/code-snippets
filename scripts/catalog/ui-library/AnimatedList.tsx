/**
 * AnimatedList — 通知のように、一定間隔で上に項目が追加されていくリスト
 *
 * 設計参考: Magic UI Animated List
 * - interval ごとに 1 件ずつ見せる。新しい項目ほど上（visibleListItems で「今見せる分」を新しい順に並べる）
 * - 追加された項目は下からふわっと拡大して入る。loop で最後まで行ったら最初から、max で表示件数を絞る
 * - 一覧は aria-live="polite" の ul。追加のたびに新しい 1 件だけが読み上げられる（aria-relevant="additions"）
 * - prefers-reduced-motion では全件を最初から表示し、タイマーも使わない
 */

import { ReactNode, useEffect, useState } from "react";

export interface AnimatedListItem {
  id: string;
  content: ReactNode;
}

/** 最初の count 件を新しい順（後に来たものを上）にして、max 件に絞る */
export function visibleListItems<T>(
  items: T[],
  count: number,
  max?: number,
): T[] {
  const shown = items
    .slice(0, Math.max(0, Math.min(count, items.length)))
    .reverse();
  return max && max > 0 ? shown.slice(0, max) : shown;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

interface AnimatedListProps {
  items: AnimatedListItem[];
  /** 追加の間隔 ms */
  interval?: number;
  loop?: boolean;
  max?: number;
  "aria-label"?: string;
  className?: string;
}

export function AnimatedList({
  items,
  interval = 1200,
  loop = false,
  max,
  "aria-label": ariaLabel = "通知",
  className = "",
}: AnimatedListProps) {
  const reduced = useReducedMotion();
  const [{ count, round }, setState] = useState({ count: 1, round: 0 });

  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => {
      setState((s) => {
        if (s.count < items.length) return { ...s, count: s.count + 1 };
        return loop ? { count: 1, round: s.round + 1 } : s;
      });
    }, interval);
    return () => clearInterval(t);
  }, [reduced, items.length, interval, loop]);

  const shown = visibleListItems(items, reduced ? items.length : count, max);
  return (
    <>
      <style>{`@keyframes alist-in{from{opacity:0;transform:translateY(16px) scale(.9)}to{opacity:1;transform:none}}`}</style>
      <ul
        aria-label={ariaLabel}
        aria-live="polite"
        aria-relevant="additions"
        className={["flex flex-col gap-3", className].join(" ")}
      >
        {shown.map((it) => (
          <li
            key={`${round}-${it.id}`}
            style={{
              animation: reduced
                ? undefined
                : "alist-in 350ms cubic-bezier(.3,1.3,.5,1) both",
            }}
          >
            {it.content}
          </li>
        ))}
      </ul>
    </>
  );
}
