/**
 * ScrollTimeline — 年の見出しが左に貼り付き、スクロールに合わせて縦線が伸びていくタイムライン（沿革・更新履歴）
 *
 * 設計参考: Aceternity Timeline
 * - 項目は ol / li。年の見出し（h3）は position: sticky で、その年の内容を読んでいる間は上に残る
 * - 縦線の伸びは純粋関数 timelineFill(top, height, viewport, anchor)（画面の anchor の高さまで塗る、0〜1）
 * - 本文の高さは ResizeObserver で測る。線と点は装飾なので aria-hidden。scroll は passive リスナー＋rAF
 * - prefers-reduced-motion では線を最初から全部塗り、遷移を付けない
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

type ScrollRoot = { current: HTMLElement | null };

export interface TimelineEntry {
  title: string;
  content: ReactNode;
}

/** 画面の anchor（0〜1）の高さまでに、要素の何割が入ったか */
export function timelineFill(
  top: number,
  height: number,
  viewport: number,
  anchor = 0.6,
): number {
  if (!(height > 0)) return 0;
  return Math.min(1, Math.max(0, (viewport * anchor - top) / height));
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

interface ScrollTimelineProps {
  items: TimelineEntry[];
  heading?: ReactNode;
  description?: ReactNode;
  scrollContainer?: ScrollRoot;
  className?: string;
}

export function ScrollTimeline({
  items,
  heading,
  description,
  scrollContainer,
  className = "",
}: ScrollTimelineProps) {
  const reduced = useReducedMotion();
  const listRef = useRef<HTMLOListElement>(null);
  const [height, setHeight] = useState(0);
  const [p, setP] = useState(0);
  const headId = useId();

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const box = scrollContainer?.current ?? null;
    const src: HTMLElement | Window = box ?? window;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const top = box ? r.top - box.getBoundingClientRect().top : r.top;
      setP(
        timelineFill(
          top,
          r.height,
          box ? box.clientHeight : window.innerHeight,
        ),
      );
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
  }, [scrollContainer]);

  const fill = reduced ? 1 : p;
  return (
    <section
      aria-labelledby={heading ? headId : undefined}
      className={["w-full bg-white px-4 py-10 md:px-8", className].join(" ")}
    >
      {(heading || description) && (
        <div className="mx-auto mb-10 max-w-5xl">
          {heading && (
            <h2
              id={headId}
              className="text-2xl font-bold text-slate-900 md:text-3xl"
            >
              {heading}
            </h2>
          )}
          {description && (
            <p className="mt-2 max-w-xl text-sm text-slate-600">
              {description}
            </p>
          )}
        </div>
      )}
      <div className="relative mx-auto max-w-5xl">
        <ol ref={listRef}>
          {items.map((it) => (
            <li
              key={it.title}
              className="flex gap-4 pb-16 pt-6 md:gap-10 md:pt-16"
            >
              <div className="sticky top-10 z-10 flex shrink-0 items-center self-start md:w-60">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white"
                >
                  <span className="h-4 w-4 rounded-full border border-slate-300 bg-slate-100" />
                </span>
                <h3 className="hidden pl-4 text-xl font-bold text-slate-400 md:block md:text-4xl">
                  {it.title}
                </h3>
              </div>
              <div className="w-full pr-2">
                <h3 className="mb-3 text-2xl font-bold text-slate-400 md:hidden">
                  {it.title}
                </h3>
                {it.content}
              </div>
            </li>
          ))}
        </ol>
        <div
          aria-hidden="true"
          className="absolute left-5 top-0 w-0.5 overflow-hidden bg-gradient-to-b from-transparent via-slate-200 to-transparent"
          style={{ height }}
        >
          <div
            className="absolute inset-x-0 top-0 w-0.5 rounded-full bg-gradient-to-t from-violet-500 via-sky-500 to-transparent"
            style={{
              height: Math.round(height * fill),
              opacity: fill > 0 ? 1 : 0,
              transition: reduced
                ? undefined
                : "height 120ms linear, opacity 200ms",
            }}
          />
        </div>
      </div>
    </section>
  );
}
