/**
 * TextAnimate — 文字・単語・行ごとに順番にふわっと現れる文字（表示範囲に入ったら開始）
 *
 * 設計参考: Magic UI Text Animate, Magic UI Blur Fade, Aceternity Text Generate Effect
 * - by（character / word / line）で分割単位を、animation（fade / blur / blur-up / slide-up / slide-down / slide-left / slide-right / scale）で出方を選ぶ
 * - IntersectionObserver で表示範囲に入ったら CSS transition を順に遅らせて開始する（once=false なら出入りのたびに再生）
 * - 単語の分割は Intl.Segmenter（word）を使うので、空白の無い日本語でも語ごとに出せる（無い環境では空白区切り）
 * - 分割した側は aria-hidden、元の文字列を sr-only で 1 回だけ読ませる。prefers-reduced-motion では最初から表示する
 * - TextGenerateEffect は単語が順にぼかしから浮かび上がる版（TextAnimate の既定値違い）
 */

import { CSSProperties, ElementType, useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type SegmenterLike = {
  segment(input: string): Iterable<{ segment: string }>;
};

function segmenter(granularity: "grapheme" | "word"): SegmenterLike | null {
  const S = (
    Intl as unknown as {
      Segmenter?: new (
        locale: string,
        options: { granularity: string },
      ) => SegmenterLike;
    }
  ).Segmenter;
  return typeof S === "function" ? new S("ja", { granularity }) : null;
}

export type SplitBy = "character" | "word" | "line";

/** 指定の単位に分ける。空白・改行も要素として残すので、連結すると元の文字列に戻る */
export function segmentText(text: string, by: SplitBy): string[] {
  if (!text) return [];
  if (by === "line") {
    const out: string[] = [];
    text.split("\n").forEach((line, i, all) => {
      out.push(line);
      if (i < all.length - 1) out.push("\n");
    });
    return out.filter((s) => s !== "");
  }
  const seg = segmenter(by === "word" ? "word" : "grapheme");
  if (seg) return Array.from(seg.segment(text), (s) => s.segment);
  return by === "word"
    ? text.split(/(\s+)/).filter((s) => s !== "")
    : Array.from(text);
}

export type TextAnimation =
  | "fade"
  | "blur"
  | "blur-up"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "slide-right"
  | "scale";

/** 出現前の見た目（出現後は opacity:1 / transform:none / filter:none） */
export function hiddenStyle(animation: TextAnimation): CSSProperties {
  switch (animation) {
    case "blur":
      return { opacity: 0, filter: "blur(10px)" };
    case "blur-up":
      return {
        opacity: 0,
        filter: "blur(10px)",
        transform: "translateY(0.5em)",
      };
    case "slide-up":
      return { opacity: 0, transform: "translateY(0.6em)" };
    case "slide-down":
      return { opacity: 0, transform: "translateY(-0.6em)" };
    case "slide-left":
      return { opacity: 0, transform: "translateX(0.6em)" };
    case "slide-right":
      return { opacity: 0, transform: "translateX(-0.6em)" };
    case "scale":
      return { opacity: 0, transform: "scale(0.6)" };
    default:
      return { opacity: 0 };
  }
}

const SHOWN: CSSProperties = { opacity: 1, transform: "none", filter: "none" };

/** 次のフレームで fn を呼ぶ（requestAnimationFrame が無い環境では setTimeout）。戻り値で取り消す */
function nextFrame(fn: () => void): () => void {
  if (typeof window.requestAnimationFrame === "function") {
    const id = window.requestAnimationFrame(fn);
    return () => window.cancelAnimationFrame(id);
  }
  const id = window.setTimeout(fn, 16);
  return () => window.clearTimeout(id);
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

/** 表示範囲に入ったかどうか（enabled=false や IntersectionObserver が無い環境では次のフレームで true） */
function useInView(
  ref: { current: Element | null },
  enabled: boolean,
  once: boolean,
): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver === "undefined") {
      // 隠れた状態を一度描いてから次のフレームで表示へ切り替える（transition を効かせるため）
      return nextFrame(() => setInView(true));
    }
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.some((e) => e.isIntersecting);
        if (hit) {
          setInView(true);
          if (once) io.disconnect();
        } else if (!once) setInView(false);
      },
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, enabled, once]);
  return inView;
}

export interface TextAnimateProps {
  children: string;
  by?: SplitBy;
  animation?: TextAnimation;
  /** 1 要素のアニメーション時間（秒） */
  duration?: number;
  /** 要素ごとの遅れ（秒） */
  stagger?: number;
  /** 全体の開始遅れ（秒） */
  delay?: number;
  startOnView?: boolean;
  once?: boolean;
  as?: ElementType;
  className?: string;
  segmentClassName?: string;
}

export function TextAnimate({
  children,
  by = "word",
  animation = "fade",
  duration = 0.5,
  stagger,
  delay = 0,
  startOnView = true,
  once = true,
  as: Tag = "p",
  className,
  segmentClassName,
}: TextAnimateProps) {
  const ref = useRef<Element | null>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref, startOnView, once);
  const shown = reduced || inView;
  const parts = segmentText(children, by);
  const step =
    stagger ?? (by === "character" ? 0.03 : by === "word" ? 0.08 : 0.2);
  let visibleIndex = 0;
  return (
    <Tag
      ref={(el: Element | null) => {
        ref.current = el;
      }}
      className={cx("whitespace-pre-wrap", className)}
      data-state={shown ? "shown" : "hidden"}
    >
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {parts.map((part, i) => {
          if (part === "\n") return <br key={i} />;
          if (/^\s+$/.test(part)) return <span key={i}>{part}</span>;
          const order = visibleIndex++;
          const style: CSSProperties = reduced
            ? SHOWN
            : {
                ...(shown ? SHOWN : hiddenStyle(animation)),
                transitionProperty: "opacity, transform, filter",
                transitionDuration: `${duration}s`,
                transitionTimingFunction: "cubic-bezier(.2,.65,.3,1)",
                transitionDelay: shown ? `${delay + order * step}s` : "0s",
              };
          return (
            <span
              key={i}
              data-segment=""
              className={cx(
                by === "line" ? "block" : "inline-block",
                "whitespace-pre",
                segmentClassName,
              )}
              style={style}
            >
              {part}
            </span>
          );
        })}
      </span>
    </Tag>
  );
}

export interface TextGenerateEffectProps {
  children: string;
  duration?: number;
  stagger?: number;
  as?: ElementType;
  className?: string;
}

/** 単語が順にぼかしから浮かび上がる文章 */
export function TextGenerateEffect({
  children,
  duration = 0.6,
  stagger = 0.12,
  as = "p",
  className,
}: TextGenerateEffectProps) {
  return (
    <TextAnimate
      by="word"
      animation="blur"
      duration={duration}
      stagger={stagger}
      as={as}
      className={cx("font-semibold leading-relaxed text-slate-900", className)}
    >
      {children}
    </TextAnimate>
  );
}
