/**
 * TextReveal — スクロールに合わせて長文の単語が薄い色から濃い色へ順に変わる表示
 *
 * 設計参考: Magic UI Text Reveal
 * - 縦に長い区画（表示領域の高さ × length）の中に文章を sticky で留め、区画をどこまでスクロールしたか（0〜1: scrollProgress）で単語ごとの濃さを決める（wordOpacity）
 * - スクロールの持ち主は一番近いスクロールする親要素（無ければ window）を自動で探す。scroll は requestAnimationFrame で間引き、破棄時に解除する
 * - 単語の分割は Intl.Segmenter（word）なので、空白の無い日本語の文章でも語ごとに色が変わる
 * - 色を変える単語は aria-hidden、元の文章を sr-only で 1 回だけ読ませる
 * - prefers-reduced-motion では長い区画を作らず、全文を濃い色で静的に表示する
 */

import { ElementType, useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type SegmenterLike = {
  segment(input: string): Iterable<{ segment: string }>;
};

/** 単語に分ける（空白も要素として残す） */
export function splitWords(text: string): string[] {
  const S = (
    Intl as unknown as {
      Segmenter?: new (
        locale: string,
        options: { granularity: string },
      ) => SegmenterLike;
    }
  ).Segmenter;
  if (typeof S === "function") {
    return Array.from(
      new S("ja", { granularity: "word" }).segment(text),
      (s) => s.segment,
    );
  }
  return text.split(/(\s+)/).filter((s) => s !== "");
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(Boolean(mq.matches));
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

const clamp01 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v);

/** 区画の上端の位置（表示領域の上端から px）・区画の高さ・表示領域の高さから進み具合（0〜1） */
export function scrollProgress(
  top: number,
  height: number,
  viewport: number,
): number {
  return clamp01(-top / Math.max(1, height - viewport));
}

/** i 番目（全 n 語）の濃さ。進み具合の区間 [i/n, (i+1)/n] で min から 1 へ */
export function wordOpacity(
  index: number,
  count: number,
  progress: number,
  min = 0.2,
): number {
  if (count <= 0) return 1;
  const t = clamp01((progress - index / count) * count);
  return Math.round((min + (1 - min) * t) * 1000) / 1000;
}

function findScrollParent(el: HTMLElement): HTMLElement | null {
  let p = el.parentElement;
  while (p) {
    const s = window.getComputedStyle(p);
    if (
      /(auto|scroll|overlay)/.test(s.overflowY) &&
      p.scrollHeight > p.clientHeight
    )
      return p;
    p = p.parentElement;
  }
  return null;
}

export interface TextRevealProps {
  children: string;
  /** 区画の長さ（表示領域の高さの何倍か） */
  length?: number;
  /** まだの単語の濃さ（0〜1） */
  minOpacity?: number;
  as?: ElementType;
  className?: string;
  textClassName?: string;
}

export function TextReveal({
  children,
  length = 2.5,
  minOpacity = 0.2,
  as: Tag = "p",
  className,
  textClassName = "text-3xl font-bold leading-relaxed text-slate-900",
}: TextRevealProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [viewport, setViewport] = useState(0);
  const words = splitWords(children);
  const count = words.filter((w) => !/^\s+$/.test(w)).length;

  useEffect(() => {
    const el = ref.current;
    if (reduced || !el) return;
    const parent = findScrollParent(el);
    const target: EventTarget = parent ?? window;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const vh = parent ? parent.clientHeight : window.innerHeight;
      const top =
        el.getBoundingClientRect().top -
        (parent ? parent.getBoundingClientRect().top : 0);
      setViewport(vh);
      setProgress(scrollProgress(top, el.offsetHeight, vh));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    measure();
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [reduced]);

  if (reduced) {
    return <Tag className={cx(textClassName, className)}>{children}</Tag>;
  }

  let order = 0;
  return (
    <div
      ref={ref}
      className={cx("relative", className)}
      style={{
        height: viewport
          ? `${Math.round(viewport * length)}px`
          : `${length * 100}vh`,
      }}
    >
      <div
        className="sticky top-0 flex items-center px-4"
        style={{ height: viewport ? `${viewport}px` : "100vh" }}
      >
        <Tag className={textClassName} data-progress={progress.toFixed(2)}>
          <span className="sr-only">{children}</span>
          <span aria-hidden="true">
            {words.map((w, i) => {
              if (/^\s+$/.test(w)) return <span key={i}>{w}</span>;
              const o = wordOpacity(order++, count, progress, minOpacity);
              return (
                <span
                  key={i}
                  style={{ opacity: o, transition: "opacity 120ms linear" }}
                >
                  {w}
                </span>
              );
            })}
          </span>
        </Tag>
      </div>
    </div>
  );
}
