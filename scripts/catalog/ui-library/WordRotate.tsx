/**
 * WordRotate — 一定間隔で単語が入れ替わる文字（縦スライド・反転・枠の幅も合わせて変わる）
 *
 * 設計参考: Magic UI Word Rotate, daisyUI Text Rotate, Aceternity Flip Words, Aceternity Container Text Flip, Aceternity Layout Text Flip
 * - WordRotate は単語が下から入り上へ抜ける。FlipWords は単語が反転しながら 1 文字ずつ浮かぶ。ContainerTextFlip は枠の幅を次の単語に合わせて伸縮させる
 * - 入れ替えは setInterval 1 本（useRotation）。ホバー中は止め（WCAG 2.2.2 の一時停止）、破棄時に必ず解除する
 * - 読み上げは入れ替わるたびに割り込まないよう、全単語を「、」でつないだ文を sr-only で 1 回だけ読ませ、見た目側は aria-hidden
 * - prefers-reduced-motion では入れ替えずに最初の単語を静的に表示する
 * - 文字の分割は Intl.Segmenter（無ければ Array.from）なので日本語の単語でも崩れない
 */

import { ElementType, useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type SegmenterLike = {
  segment(input: string): Iterable<{ segment: string }>;
};

export function splitGraphemes(text: string): string[] {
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
      new S("ja", { granularity: "grapheme" }).segment(text),
      (s) => s.segment,
    );
  }
  return Array.from(text);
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

/** 次の単語の番号（末尾の次は先頭） */
export const nextIndex = (index: number, count: number) =>
  count > 0 ? (index + 1) % count : 0;

/** interval ごとに番号を進める。prev は直前の番号（最初は null） */
export function useRotation(count: number, interval: number, active: boolean) {
  const [state, setState] = useState<{ index: number; prev: number | null }>({
    index: 0,
    prev: null,
  });
  useEffect(() => {
    if (!active || count < 2 || interval <= 0) return;
    const id = window.setInterval(
      () =>
        setState((s) => ({ index: nextIndex(s.index, count), prev: s.index })),
      interval,
    );
    return () => window.clearInterval(id);
  }, [active, count, interval]);
  const index = count ? state.index % count : 0;
  return { index, prev: state.prev };
}

const CSS = `@keyframes wrt-in{from{transform:translateY(100%);opacity:0}to{transform:none;opacity:1}}@keyframes wrt-out{from{transform:none;opacity:1}to{transform:translateY(-100%);opacity:0}}@keyframes wrt-flip-in{from{transform:rotateX(-80deg);opacity:0}to{transform:none;opacity:1}}@keyframes wrt-flip-out{to{transform:translateY(-0.5em) scale(1.3);opacity:0;filter:blur(8px)}}@keyframes wrt-letter{from{opacity:0;filter:blur(6px);transform:translateY(0.4em)}to{opacity:1;filter:none;transform:none}}@media (prefers-reduced-motion: reduce){[data-wrt]{animation:none!important;transition:none!important}}`;

interface RotateBase {
  words: string[];
  /** 入れ替え間隔（ミリ秒） */
  interval?: number;
  pauseOnHover?: boolean;
  as?: ElementType;
  className?: string;
}

export interface WordRotateProps extends RotateBase {
  duration?: number;
}

/** 単語が縦に入れ替わる */
export function WordRotate({
  words,
  interval = 2500,
  pauseOnHover = true,
  duration = 0.4,
  as: Tag = "span",
  className,
}: WordRotateProps) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState(false);
  const { index, prev } = useRotation(
    words.length,
    interval,
    !reduced && !hover,
  );
  const anim = (name: string) => ({
    animationName: name,
    animationDuration: `${duration}s`,
    animationTimingFunction: "cubic-bezier(.3,.7,.3,1)",
    animationFillMode: "both" as const,
  });
  return (
    <Tag
      className={cx("inline-flex", className)}
      onMouseEnter={() => pauseOnHover && setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span className="sr-only">{words.join("、")}</span>
      <span
        aria-hidden="true"
        className="relative inline-grid overflow-hidden align-bottom"
      >
        <style>{CSS}</style>
        {prev !== null && !reduced && (
          <span
            key={`out-${prev}-${index}`}
            data-wrt=""
            className="col-start-1 row-start-1 whitespace-nowrap"
            style={anim("wrt-out")}
          >
            {words[prev]}
          </span>
        )}
        <span
          key={`in-${index}`}
          data-wrt=""
          data-testid="word-rotate-current"
          className="col-start-1 row-start-1 whitespace-nowrap"
          style={prev !== null && !reduced ? anim("wrt-in") : undefined}
        >
          {words[index]}
        </span>
      </span>
    </Tag>
  );
}

export interface FlipWordsProps extends RotateBase {
  /** 1 文字ごとの遅れ（秒） */
  letterDelay?: number;
}

/** 単語が反転しながら変わる */
export function FlipWords({
  words,
  interval = 3000,
  pauseOnHover = true,
  letterDelay = 0.04,
  as: Tag = "span",
  className,
}: FlipWordsProps) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState(false);
  const { index, prev } = useRotation(
    words.length,
    interval,
    !reduced && !hover,
  );
  const animate = prev !== null && !reduced;
  const letters = splitGraphemes(words[index] ?? "");
  return (
    <Tag
      className={cx("inline-flex", className)}
      onMouseEnter={() => pauseOnHover && setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span className="sr-only">{words.join("、")}</span>
      <span
        aria-hidden="true"
        className="relative inline-grid"
        style={{ perspective: "600px" }}
      >
        <style>{CSS}</style>
        {animate && prev !== null && (
          <span
            key={`out-${prev}-${index}`}
            data-wrt=""
            className="pointer-events-none col-start-1 row-start-1 whitespace-nowrap"
            style={{
              animationName: "wrt-flip-out",
              animationDuration: "0.4s",
              animationFillMode: "both",
            }}
          >
            {words[prev]}
          </span>
        )}
        <span
          key={`in-${index}`}
          data-wrt=""
          data-testid="flip-words-current"
          className="col-start-1 row-start-1 inline-block whitespace-nowrap"
          style={
            animate
              ? {
                  animationName: "wrt-flip-in",
                  animationDuration: "0.45s",
                  animationFillMode: "both",
                  transformOrigin: "50% 100%",
                }
              : undefined
          }
        >
          {letters.map((ch, i) => (
            <span
              key={i}
              data-wrt=""
              className="inline-block whitespace-pre"
              style={
                animate
                  ? {
                      animationName: "wrt-letter",
                      animationDuration: "0.35s",
                      animationDelay: `${0.1 + i * letterDelay}s`,
                      animationFillMode: "both",
                    }
                  : undefined
              }
            >
              {ch}
            </span>
          ))}
        </span>
      </span>
    </Tag>
  );
}

export interface ContainerTextFlipProps extends RotateBase {
  /** 枠のクラス（背景・角丸・影など） */
  containerClassName?: string;
}

/** 枠の幅も単語に合わせて伸び縮みする */
export function ContainerTextFlip({
  words,
  interval = 3000,
  pauseOnHover = true,
  as: Tag = "span",
  className,
  containerClassName = "rounded-lg bg-gradient-to-b from-white to-slate-100 px-3 py-1 shadow ring-1 ring-slate-200",
}: ContainerTextFlipProps) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState(false);
  const { index, prev } = useRotation(
    words.length,
    interval,
    !reduced && !hover,
  );
  const measureRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [widths, setWidths] = useState<number[]>([]);
  const wordsKey = words.join("\u0000");

  useEffect(() => {
    const measure = () =>
      setWidths(
        measureRefs.current
          .slice(0, words.length)
          .map((el) => (el ? el.getBoundingClientRect().width : 0)),
      );
    measure();
    const first = measureRefs.current[0];
    if (typeof ResizeObserver === "undefined" || !first) return;
    const ro = new ResizeObserver(measure);
    ro.observe(first);
    return () => ro.disconnect();
  }, [wordsKey, words.length]);

  const w = widths[index];
  const animate = prev !== null && !reduced;
  return (
    <Tag
      className={cx("inline-flex", className)}
      onMouseEnter={() => pauseOnHover && setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span className="sr-only">{words.join("、")}</span>
      <span
        aria-hidden="true"
        className={cx("relative inline-block align-bottom", containerClassName)}
      >
        <style>{CSS}</style>
        <span
          data-wrt=""
          className="relative inline-block overflow-hidden whitespace-nowrap"
          style={{
            width: w ? `${Math.ceil(w)}px` : undefined,
            transition: "width 0.45s cubic-bezier(.3,.7,.3,1)",
          }}
        >
          <span
            key={`in-${index}`}
            data-testid="container-flip-current"
            className="inline-block"
          >
            {splitGraphemes(words[index] ?? "").map((ch, i) => (
              <span
                key={i}
                data-wrt=""
                className="inline-block whitespace-pre"
                style={
                  animate
                    ? {
                        animationName: "wrt-letter",
                        animationDuration: "0.3s",
                        animationDelay: `${i * 0.03}s`,
                        animationFillMode: "both",
                      }
                    : undefined
                }
              >
                {ch}
              </span>
            ))}
          </span>
        </span>
        <span className="pointer-events-none invisible absolute left-0 top-0 h-0 overflow-hidden">
          {words.map((word, i) => (
            <span
              key={i}
              ref={(el) => {
                measureRefs.current[i] = el;
              }}
              className="inline-block whitespace-nowrap"
            >
              {word}
            </span>
          ))}
        </span>
      </span>
    </Tag>
  );
}
