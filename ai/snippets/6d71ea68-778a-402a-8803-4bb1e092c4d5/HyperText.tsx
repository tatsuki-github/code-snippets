/**
 * HyperText — 文字が乱数で入れ替わってから正しい文字に落ち着く文字（ホバーで再生）と、記号の羅列から順に解読される文字
 *
 * 設計参考: Magic UI Hyper Text, Aceternity Encrypted Text
 * - HyperText は描画直後（または表示範囲に入ったとき）とホバー時に、左から順に正しい文字へ落ち着く。進み具合は requestAnimationFrame で時間から計算する
 * - 入れ替え用の文字は元の文字の種類で選ぶ（英字→英大文字、数字→数字、日本語など→カタカナ）。空白・記号はそのまま残すので文の形が崩れない
 * - EncryptedText は記号の羅列が一定間隔で 1 文字ずつ解読される。未解読の文字は薄い色で表示する
 * - 乱数を使う表示は aria-hidden、元の文字列を sr-only で 1 回だけ読ませる。SSR の初回描画では乱数を使わない（決まった文字を出す）
 * - prefers-reduced-motion では入れ替えずに正しい文字をそのまま表示する
 */

import { ElementType, useCallback, useEffect, useRef, useState } from "react";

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

export const LATIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const DIGITS = "0123456789";
export const KATAKANA =
  "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン";
export const SYMBOLS = "!@#$%^&*()_+-=<>?/[]{}|~";

/** 入れ替えに使う文字の候補。空白・記号は null（入れ替えない） */
export function scrambleSetFor(ch: string): string | null {
  if (/^\s$/.test(ch) || ch === "") return null;
  if (/^[A-Za-z]$/.test(ch)) return LATIN;
  if (/^[0-9]$/.test(ch)) return DIGITS;
  if (/^[\p{P}\p{S}]$/u.test(ch)) return null;
  return KATAKANA;
}

/** revealed 文字目までは正しい文字、それ以降は乱数の文字にした 1 コマ */
export function scrambleFrame(
  chars: string[],
  revealed: number,
  rand: () => number = Math.random,
  charset?: string,
): string[] {
  return chars.map((ch, i) => {
    if (i < revealed) return ch;
    const set = charset ?? scrambleSetFor(ch);
    if (!set || /^\s$/.test(ch)) return ch;
    const list = Array.from(set);
    return list[Math.floor(rand() * list.length) % list.length];
  });
}

export interface HyperTextProps {
  children: string;
  /** 全部の文字が落ち着くまでの時間（ミリ秒） */
  duration?: number;
  animateOnMount?: boolean;
  animateOnHover?: boolean;
  /** 入れ替えに使う文字（省略時は元の文字の種類から選ぶ） */
  charset?: string;
  as?: ElementType;
  className?: string;
}

export function HyperText({
  children,
  duration = 800,
  animateOnMount = true,
  animateOnHover = true,
  charset,
  as: Tag = "span",
  className = "font-mono",
}: HyperTextProps) {
  const chars = splitGraphemes(children);
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState<string[] | null>(null);
  const raf = useRef(0);
  const charsKey = chars.join("\u0000");

  const stop = useCallback(() => {
    if (raf.current && typeof window !== "undefined")
      window.cancelAnimationFrame(raf.current);
    raf.current = 0;
  }, []);

  const play = useCallback(() => {
    if (
      reduced ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    )
      return;
    stop();
    const list = charsKey ? charsKey.split("\u0000") : [];
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const p = Math.min(1, (t - start) / Math.max(1, duration));
      if (p >= 1) {
        setFrame(null);
        raf.current = 0;
        return;
      }
      setFrame(
        scrambleFrame(list, Math.floor(p * list.length), Math.random, charset),
      );
      raf.current = window.requestAnimationFrame(tick);
    };
    raf.current = window.requestAnimationFrame(tick);
  }, [reduced, stop, charsKey, duration, charset]);

  useEffect(() => {
    if (animateOnMount) play();
    return stop;
  }, [animateOnMount, play, stop]);

  const shown = frame ?? chars;
  return (
    <Tag
      className={cx("inline-block", className)}
      onMouseEnter={animateOnHover ? play : undefined}
      data-scrambling={frame ? "" : undefined}
    >
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {shown.map((ch, i) => (
          <span key={i} className="inline-block whitespace-pre">
            {ch}
          </span>
        ))}
      </span>
    </Tag>
  );
}

/** 解読前の決まった記号の並び（SSR でも同じになるよう乱数を使わない） */
export function placeholderFrame(chars: string[], charset = SYMBOLS): string[] {
  const list = Array.from(charset);
  return chars.map((ch, i) =>
    /^\s$/.test(ch) ? ch : list[(i * 7) % list.length],
  );
}

export interface EncryptedTextProps {
  children: string;
  /** 1 文字解読されるまでの間隔（ミリ秒） */
  revealDelayMs?: number;
  /** 未解読の記号が入れ替わる間隔（ミリ秒） */
  flipDelayMs?: number;
  charset?: string;
  startOnView?: boolean;
  as?: ElementType;
  className?: string;
  encryptedClassName?: string;
  revealedClassName?: string;
}

export function EncryptedText({
  children,
  revealDelayMs = 60,
  flipDelayMs = 50,
  charset = SYMBOLS,
  startOnView = true,
  as: Tag = "span",
  className = "font-mono",
  encryptedClassName = "text-slate-400",
  revealedClassName = "",
}: EncryptedTextProps) {
  const chars = splitGraphemes(children);
  const reduced = useReducedMotion();
  const ref = useRef<Element | null>(null);
  const [started, setStarted] = useState(!startOnView);
  const [revealed, setRevealed] = useState(0);
  const [frame, setFrame] = useState<string[]>(() =>
    placeholderFrame(chars, charset),
  );
  const total = chars.length;
  const charsKey = chars.join("\u0000");

  useEffect(() => {
    if (!startOnView || started) return;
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
  }, [startOnView, started]);

  useEffect(() => {
    setRevealed(0);
  }, [charsKey]);

  useEffect(() => {
    if (!started || reduced) return;
    const list = charsKey ? charsKey.split("\u0000") : [];
    const begin = Date.now();
    const id = window.setInterval(
      () => {
        const r = Math.min(
          list.length,
          Math.floor((Date.now() - begin) / Math.max(1, revealDelayMs)),
        );
        setRevealed(r);
        setFrame(scrambleFrame(list, r, Math.random, charset));
        if (r >= list.length) window.clearInterval(id);
      },
      Math.max(16, flipDelayMs),
    );
    return () => window.clearInterval(id);
  }, [started, reduced, charsKey, revealDelayMs, flipDelayMs, charset]);

  const done = reduced || revealed >= total;
  return (
    <Tag
      ref={(el: Element | null) => {
        ref.current = el;
      }}
      className={cx("inline-block", className)}
      data-done={done ? "" : undefined}
    >
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {chars.map((ch, i) => {
          const ok = done || i < revealed;
          return (
            <span
              key={i}
              className={cx(
                "whitespace-pre",
                ok ? revealedClassName : encryptedClassName,
              )}
            >
              {ok ? ch : (frame[i] ?? ch)}
            </span>
          );
        })}
      </span>
    </Tag>
  );
}
