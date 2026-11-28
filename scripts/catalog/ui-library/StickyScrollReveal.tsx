/**
 * StickyScrollReveal — 左の文章をスクロールすると、右に貼り付いた枠の中身が順に切り替わる
 *
 * 設計参考: Aceternity Sticky Scroll Reveal
 * - 部品自体が高さ固定のスクロール領域（role="region"、tabIndex=0 でキーボードでもスクロールできる）
 * - スクロール割合から今の項目を純粋関数 activeRevealIndex(progress, count) で決める（いちばん近い区切り）
 * - 今の項目の見出しは濃く、他は薄く。右の枠は aria-live="polite" で切り替わりを伝え、背景色も項目ごとに変える
 * - scroll は passive リスナー＋rAF。prefers-reduced-motion では色・中身の遷移を付けない
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

export interface RevealItem {
  title: string;
  description: ReactNode;
  content: ReactNode;
}

/** 0〜1 の割合に最も近い区切り（i / (count-1)）の番号 */
export function activeRevealIndex(progress: number, count: number): number {
  if (count <= 1) return 0;
  const p = Math.min(1, Math.max(0, progress));
  return Math.round(p * (count - 1));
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

const BG = ["#0f172a", "#111827", "#1e1b4b", "#042f2e"];

interface StickyScrollRevealProps {
  items: RevealItem[];
  /** 領域の高さ(px) */
  height?: number;
  /** 項目ごとの背景色 */
  colors?: string[];
  "aria-label"?: string;
  className?: string;
}

export function StickyScrollReveal({
  items,
  height = 420,
  colors = BG,
  "aria-label": ariaLabel = "機能の紹介",
  className = "",
}: StickyScrollRevealProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const baseId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const max = el.scrollHeight - el.clientHeight;
      setActive(
        activeRevealIndex(max > 0 ? el.scrollTop / max : 0, items.length),
      );
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [items.length]);

  const tr = reduced
    ? undefined
    : "background-color 400ms ease, opacity 300ms ease";
  return (
    <div
      ref={ref}
      role="region"
      aria-label={ariaLabel}
      tabIndex={0}
      className={[
        "relative overflow-y-auto rounded-2xl p-8 outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
        className,
      ].join(" ")}
      style={{
        height,
        backgroundColor: colors[active % colors.length],
        transition: tr,
      }}
    >
      <div className="flex gap-10">
        <ol className="max-w-md flex-1">
          {items.map((it, i) => (
            <li
              key={it.title}
              aria-current={i === active ? "step" : undefined}
              className="py-16 first:pt-4 last:pb-40"
            >
              <h3
                id={`${baseId}-${i}`}
                className="text-2xl font-bold text-slate-100"
                style={{ opacity: i === active ? 1 : 0.3, transition: tr }}
              >
                {it.title}
              </h3>
              <div
                className="mt-4 max-w-sm text-sm leading-relaxed text-slate-300"
                style={{ opacity: i === active ? 1 : 0.3, transition: tr }}
              >
                {it.description}
              </div>
              {/* 狭い画面では右の枠を出さず、その場に中身を置く */}
              <div className="mt-6 overflow-hidden rounded-xl lg:hidden">
                {it.content}
              </div>
            </li>
          ))}
        </ol>
        <div
          className="sticky top-8 hidden h-60 w-80 shrink-0 self-start overflow-hidden rounded-xl bg-white shadow-xl lg:block"
          aria-live="polite"
          aria-labelledby={`${baseId}-${active}`}
        >
          <div
            key={active}
            className="h-full w-full"
            style={{
              animation: reduced ? undefined : "ssr-fade 350ms ease-out",
            }}
          >
            {items[active]?.content}
          </div>
        </div>
      </div>
      <style>{`@keyframes ssr-fade{from{opacity:0;transform:scale(.98)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
}
