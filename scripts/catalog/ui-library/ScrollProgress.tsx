/**
 * ScrollProgress — ページ（または要素）をどこまで読んだかを上端の細いバーで示す
 *
 * 設計参考: Magic UI Scroll Progress
 * - 割合は純粋関数 scrollProgress(scrollTop, scrollHeight, clientHeight)。スクロールできないときは 0
 * - target を渡すとその要素、渡さなければページ全体を見る。scroll は passive リスナー＋rAF で間引く
 * - バーは transform: scaleX で伸ばす（レイアウトを起こさない）。role="progressbar" と aria-valuenow を持つ
 * - prefers-reduced-motion では補間の遷移を付けず、位置にそのまま合わせる
 */

import { useEffect, useState } from "react";

type ScrollRoot = { current: HTMLElement | null };

/** 0〜1 のスクロール割合 */
export function scrollProgress(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
): number {
  const max = scrollHeight - clientHeight;
  if (!(max > 0)) return 0;
  return Math.min(1, Math.max(0, scrollTop / max));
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

interface ScrollProgressProps {
  target?: ScrollRoot;
  /** fixed: 画面上端 / sticky: 親のスクロール領域の上端 */
  position?: "fixed" | "sticky";
  height?: number;
  "aria-label"?: string;
  className?: string;
}

export function ScrollProgress({
  target,
  position = "fixed",
  height = 3,
  "aria-label": ariaLabel = "読み進めた割合",
  className = "",
}: ScrollProgressProps) {
  const reduced = useReducedMotion();
  const [p, setP] = useState(0);

  useEffect(() => {
    const el = target?.current ?? null;
    const src: HTMLElement | Window = el ?? window;
    let raf = 0;
    const read = () => {
      raf = 0;
      if (el)
        setP(scrollProgress(el.scrollTop, el.scrollHeight, el.clientHeight));
      else {
        const d = document.documentElement;
        setP(
          scrollProgress(window.scrollY, d.scrollHeight, window.innerHeight),
        );
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    src.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      src.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [target]);

  const pct = Math.round(p * 100);
  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={[
        position === "fixed" ? "fixed" : "sticky",
        "inset-x-0 top-0 z-50 w-full",
        className,
      ].join(" ")}
      style={{ height }}
    >
      <div
        className="h-full w-full origin-left bg-gradient-to-r from-sky-500 via-indigo-500 to-fuchsia-500"
        style={{
          transform: `scaleX(${p})`,
          transition: reduced ? undefined : "transform 80ms linear",
        }}
      />
    </div>
  );
}
