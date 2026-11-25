/**
 * ScrollArea — 細いスクロールバーと「まだ続きがある」影を持つスクロール領域（サイドバー・長いリスト・表）
 *
 * 設計参考: shadcn/ui ScrollArea, Mantine ScrollArea, Chakra UI ScrollArea
 * - ネイティブのスクロールのまま（慣性・ホイール・キーボード・読み上げがそのまま使える）、見た目だけ細くする
 * - 上下（横）に続きがあるときだけ端に影を出す。スクロール位置と中身のサイズ変化（ResizeObserver）で更新
 * - キーボードでスクロールできるよう tabIndex=0 と aria-label を付ける（中にフォーカスできる要素がなくても操作できる）
 * - direction="horizontal" / "both" で横スクロールにも対応
 */

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";

interface ScrollAreaProps {
  children: ReactNode;
  "aria-label": string;
  maxHeight?: number | string;
  direction?: "vertical" | "horizontal" | "both";
  className?: string;
}

export type Edges = { top: boolean; bottom: boolean; left: boolean; right: boolean };

/** スクロール位置から、続きがある方向を返す */
export function overflowEdges(el: { scrollTop: number; scrollLeft: number; scrollHeight: number; scrollWidth: number; clientHeight: number; clientWidth: number }): Edges {
  return {
    top: el.scrollTop > 1,
    bottom: el.scrollTop + el.clientHeight < el.scrollHeight - 1,
    left: el.scrollLeft > 1,
    right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
  };
}

const shadow = "pointer-events-none absolute z-10 from-slate-900/10 to-transparent transition-opacity";

export function ScrollArea({ children, "aria-label": ariaLabel, maxHeight = 300, direction = "vertical", className = "" }: ScrollAreaProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<Edges>({ top: false, bottom: false, left: false, right: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next = overflowEdges(el);
    setEdges((cur) => (cur.top === next.top && cur.bottom === next.bottom && cur.left === next.left && cur.right === next.right ? cur : next));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [update]);

  const v = direction !== "horizontal";
  const h = direction !== "vertical";
  return (
    <div className={["relative", className].join(" ")}>
      {v && <div aria-hidden className={[shadow, "inset-x-0 top-0 h-3 bg-gradient-to-b", edges.top ? "opacity-100" : "opacity-0"].join(" ")} />}
      {v && <div aria-hidden className={[shadow, "inset-x-0 bottom-0 h-3 bg-gradient-to-t", edges.bottom ? "opacity-100" : "opacity-0"].join(" ")} />}
      {h && <div aria-hidden className={[shadow, "inset-y-0 left-0 w-3 bg-gradient-to-r", edges.left ? "opacity-100" : "opacity-0"].join(" ")} />}
      {h && <div aria-hidden className={[shadow, "inset-y-0 right-0 w-3 bg-gradient-to-l", edges.right ? "opacity-100" : "opacity-0"].join(" ")} />}
      <div
        ref={ref}
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        style={{ maxHeight: v ? maxHeight : undefined }}
        className={[
          "outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
          v ? "overflow-y-auto" : "overflow-y-hidden",
          h ? "overflow-x-auto" : "overflow-x-hidden",
          "[scrollbar-color:theme(colors.slate.300)_transparent] [scrollbar-width:thin]",
          "[&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-track]:bg-transparent",
        ].join(" ")}
      >
        <div className={h ? "w-max min-w-full" : ""}>{children}</div>
      </div>
    </div>
  );
}
