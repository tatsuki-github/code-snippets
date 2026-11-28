/**
 * TypingAnimation — 1 文字ずつ打ち込まれるタイプライター風の文字（カーソル点滅・複数文の打って消すループ）
 *
 * 設計参考: Magic UI Typing Animation, Aceternity Typewriter Effect
 * - 打つ → 止まる → 消す → 次の文 の遷移を純粋関数 typingStep にまとめ、setTimeout 1 本で進める（破棄時に必ず解除）
 * - 文字は Intl.Segmenter（無ければ Array.from）で書記素単位に数えるので、日本語・絵文字も 1 文字ずつ正しく打てる
 * - 打っている途中の表示は aria-hidden、元の文（複数なら「、」でつないだもの）を sr-only で 1 回だけ読ませる
 * - prefers-reduced-motion では打たずに最初の文（TypewriterEffect は全文）をそのまま表示し、カーソルも点滅させない
 * - TypewriterEffect は単語ごとに色（className）を変えられる版。表示範囲に入ってから打ち始める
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

function useStartOnView(
  ref: { current: Element | null },
  enabled: boolean,
): boolean {
  const [started, setStarted] = useState(!enabled);
  useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setStarted(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setStarted(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, enabled]);
  return started;
}

export type TypingPhase = "typing" | "pausing" | "deleting" | "done";

export interface TypingState {
  /** 何番目の文か */
  index: number;
  /** 表示している文字数（書記素単位） */
  length: number;
  phase: TypingPhase;
}

export const initialTyping: TypingState = {
  index: 0,
  length: 0,
  phase: "typing",
};

/** 1 ステップ進める。lengths は各文の文字数、loop=false なら最後の文を打ち終えたら done */
export function typingStep(
  state: TypingState,
  lengths: number[],
  loop: boolean,
): TypingState {
  const n = lengths.length;
  if (!n || state.phase === "done") return { ...state, phase: "done" };
  const full = lengths[state.index] ?? 0;
  switch (state.phase) {
    case "typing":
      if (state.length < full) return { ...state, length: state.length + 1 };
      if (!loop && state.index === n - 1) return { ...state, phase: "done" };
      return { ...state, phase: "pausing" };
    case "pausing":
      return { ...state, phase: "deleting" };
    case "deleting":
      if (state.length > 0) return { ...state, length: state.length - 1 };
      return { index: (state.index + 1) % n, length: 0, phase: "typing" };
    default:
      return state;
  }
}

/** 次のステップまでの待ち時間（ミリ秒） */
export function typingDelay(
  state: TypingState,
  opts: { typeSpeed: number; deleteSpeed: number; pauseDelay: number },
): number {
  if (state.phase === "deleting") return opts.deleteSpeed;
  if (state.phase === "pausing") return opts.pauseDelay;
  return opts.typeSpeed;
}

const CURSOR_CSS = `@keyframes tya-blink{0%,49%{opacity:1}50%,100%{opacity:0}}@media (prefers-reduced-motion: reduce){[data-tya-cursor]{animation:none!important}}`;

type CursorStyle = "line" | "block" | "underscore";

function Cursor({
  kind,
  blink,
  className,
}: {
  kind: CursorStyle;
  blink: boolean;
  className?: string;
}) {
  const shape =
    kind === "block"
      ? "ml-0.5 h-[1em] w-[0.55em] bg-current align-[-0.12em]"
      : kind === "underscore"
        ? "ml-0.5 h-[0.12em] w-[0.6em] bg-current align-baseline"
        : "ml-0.5 h-[1.1em] w-[2px] bg-current align-[-0.15em]";
  return (
    <span
      aria-hidden="true"
      data-tya-cursor=""
      className={cx("inline-block", shape, className)}
      style={{
        animationName: blink ? "tya-blink" : undefined,
        animationDuration: "1s",
        animationIterationCount: "infinite",
        animationTimingFunction: "steps(1)",
      }}
    />
  );
}

export interface TypingAnimationProps {
  /** 1 文、または打って消すを繰り返す複数の文 */
  children: string | string[];
  typeSpeed?: number;
  deleteSpeed?: number;
  pauseDelay?: number;
  /** 打ち始めるまでの遅れ（ミリ秒） */
  delay?: number;
  /** 複数文のとき既定で true */
  loop?: boolean;
  showCursor?: boolean;
  cursorStyle?: CursorStyle;
  startOnView?: boolean;
  as?: ElementType;
  className?: string;
}

export function TypingAnimation({
  children,
  typeSpeed = 80,
  deleteSpeed = 40,
  pauseDelay = 1500,
  delay = 0,
  loop,
  showCursor = true,
  cursorStyle = "line",
  startOnView = true,
  as: Tag = "span",
  className,
}: TypingAnimationProps) {
  const texts = Array.isArray(children) ? children : [children];
  const key = texts.join("\u0000");
  const graphemes = texts.map(splitGraphemes);
  const lengthsKey = graphemes.map((g) => g.length).join(",");
  const shouldLoop = loop ?? texts.length > 1;
  const ref = useRef<Element | null>(null);
  const reduced = useReducedMotion();
  const started = useStartOnView(ref, startOnView);
  const [state, setState] = useState<TypingState>(initialTyping);
  const [ready, setReady] = useState(delay <= 0);

  useEffect(() => setState(initialTyping), [key]);

  useEffect(() => {
    if (!started || ready || reduced) return;
    const id = window.setTimeout(() => setReady(true), delay);
    return () => window.clearTimeout(id);
  }, [started, ready, reduced, delay]);

  useEffect(() => {
    if (!started || !ready || reduced || state.phase === "done") return;
    const lengths = lengthsKey ? lengthsKey.split(",").map(Number) : [];
    const id = window.setTimeout(
      () => setState((s) => typingStep(s, lengths, shouldLoop)),
      typingDelay(state, { typeSpeed, deleteSpeed, pauseDelay }),
    );
    return () => window.clearTimeout(id);
  }, [
    state,
    started,
    ready,
    reduced,
    lengthsKey,
    shouldLoop,
    typeSpeed,
    deleteSpeed,
    pauseDelay,
  ]);

  const visible = reduced
    ? (texts[0] ?? "")
    : (graphemes[state.index] ?? []).slice(0, state.length).join("");
  return (
    <>
      <Tag
        ref={(el: Element | null) => {
          ref.current = el;
        }}
        className={cx("whitespace-pre-wrap", className)}
        data-phase={reduced ? "done" : state.phase}
      >
        <span className="sr-only">{texts.join("、")}</span>
        <span aria-hidden="true" data-testid="typing-visible">
          {visible}
        </span>
        {showCursor && <Cursor kind={cursorStyle} blink={!reduced} />}
      </Tag>
      <style>{CURSOR_CSS}</style>
    </>
  );
}

export interface TypewriterWord {
  text: string;
  className?: string;
}

/** 全体の n 文字目までを単語ごとに切り出す */
export function sliceWords(words: TypewriterWord[], count: number): string[] {
  let rest = Math.max(0, count);
  return words.map((w) => {
    const g = splitGraphemes(w.text);
    const take = Math.min(g.length, rest);
    rest -= take;
    return g.slice(0, take).join("");
  });
}

export interface TypewriterEffectProps {
  words: TypewriterWord[];
  /** 単語の間に空白を入れる（日本語なら false） */
  spaced?: boolean;
  speed?: number;
  delay?: number;
  as?: ElementType;
  className?: string;
  cursorClassName?: string;
}

/** 単語ごとに色を変えられるタイプライター */
export function TypewriterEffect({
  words,
  spaced = true,
  speed = 70,
  delay = 0,
  as: Tag = "p",
  className,
  cursorClassName = "text-sky-500",
}: TypewriterEffectProps) {
  const joined = words.map((w) => w.text).join(spaced ? " " : "");
  const list = spaced
    ? words.map((w, i) =>
        i < words.length - 1 ? { ...w, text: `${w.text} ` } : w,
      )
    : words;
  const total = list.reduce((n, w) => n + splitGraphemes(w.text).length, 0);
  const ref = useRef<Element | null>(null);
  const reduced = useReducedMotion();
  const started = useStartOnView(ref, true);
  const [count, setCount] = useState(0);

  useEffect(() => setCount(0), [joined]);
  useEffect(() => {
    if (!started || reduced || count >= total) return;
    const id = window.setTimeout(
      () => setCount((c) => c + 1),
      count === 0 ? delay + speed : speed,
    );
    return () => window.clearTimeout(id);
  }, [started, reduced, count, total, speed, delay]);

  const parts = sliceWords(list, reduced ? total : count);
  return (
    <>
      <Tag
        ref={(el: Element | null) => {
          ref.current = el;
        }}
        className={cx("font-bold", className)}
      >
        <span className="sr-only">{joined}</span>
        <span aria-hidden="true" className="whitespace-pre-wrap">
          {parts.map((p, i) =>
            p ? (
              <span key={i} className={list[i].className}>
                {p}
              </span>
            ) : null,
          )}
        </span>
        <Cursor kind="block" blink={!reduced} className={cursorClassName} />
      </Tag>
      <style>{CURSOR_CSS}</style>
    </>
  );
}
