/**
 * GradientText — グラデーション・光・色の揺らぎで文字を飾る見出し用の部品群
 *
 * 設計参考: Magic UI Animated Gradient Text, Magic UI Aurora Text, Magic UI Animated Shiny Text, Magic UI Dia Text Reveal, Aceternity Colourful Text, Aceternity Canvas Text
 * - AnimatedGradientText（流れるグラデーション）・AuroraText（オーロラ風の色の揺らぎ）・ShinyText（光が横切る）は background-clip:text の 1 要素で描き、文字は分割しない（読み上げはそのまま）
 * - ColourfulText（文字ごとに色が変わる）は文字単位に分割し、分割した側を aria-hidden、元の文字列を sr-only で 1 回だけ読ませる
 * - DiaTextReveal は光の帯が一度だけ走って文字が現れる（表示範囲に入ったら開始）。StripedText は曲線の縞模様（SVG の data URI）を文字の形に切り抜いて流す
 * - prefers-reduced-motion: reduce ではどれも動かさず、最終状態（色の付いた文字）を静的に表示する
 * - 日本語でも崩れないよう、文字の分割は Intl.Segmenter（無ければ Array.from）で書記素単位に行う
 */

import { CSSProperties, ElementType, useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type SegmenterLike = {
  segment(input: string): Iterable<{ segment: string }>;
};

/** 文字列を書記素（見た目の 1 文字）単位に分ける。絵文字・結合文字・日本語でも崩れない */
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

/** 色の配列からループするグラデーションを作る（最初の色を末尾にも置いて継ぎ目をなくす） */
export function gradientCss(colors: string[], angle = 90): string {
  const list = colors.length ? colors : ["#6366f1", "#ec4899"];
  const loop = list.length > 1 ? [...list, list[0]] : [list[0], list[0]];
  return `linear-gradient(${angle}deg, ${loop.join(", ")})`;
}

/** ColourfulText の i 文字目の色（offset ずつずらして循環させる） */
export function colourAt(
  index: number,
  offset: number,
  palette: string[],
): string {
  if (!palette.length) return "currentColor";
  const n = palette.length;
  return palette[(((index + offset) % n) + n) % n];
}

/** StripedText の縞模様（波打つ曲線を何本も重ねた SVG）を data URI で返す */
export function wavePatternSvg(
  colors: string[],
  width = 80,
  height = 24,
): string {
  const list = colors.length ? colors : ["#0ea5e9", "#a855f7"];
  const step = height / list.length;
  const paths = list
    .map((c, i) => {
      const y = step * i + step / 2;
      const a = step * 0.45;
      const d = `M0 ${y} Q ${width / 4} ${y - a} ${width / 2} ${y} T ${width} ${y}`;
      return `<path d='${d}' fill='none' stroke='${c}' stroke-width='${(step * 0.7).toFixed(2)}' stroke-linecap='round'/>`;
    })
    .join("");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>${paths}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const KEYFRAMES = `@keyframes gtx-flow{to{background-position:200% 50%}}@keyframes gtx-aurora{0%{background-position:0% 50%;filter:hue-rotate(0deg)}33%{background-position:100% 0%}66%{background-position:50% 100%;filter:hue-rotate(25deg)}100%{background-position:0% 50%;filter:hue-rotate(0deg)}}@keyframes gtx-shine{from{background-position:150% 0}to{background-position:-50% 0}}@keyframes gtx-dia{from{background-position:100% 0}to{background-position:0% 0}}@media (prefers-reduced-motion: reduce){[data-gtx]{animation:none!important;transition:none!important}}`;

const clipText: CSSProperties = {
  backgroundClip: "text",
  WebkitBackgroundClip: "text",
  color: "transparent",
  WebkitTextFillColor: "transparent",
};

interface BaseProps {
  children: string;
  as?: ElementType;
  className?: string;
}

export interface AnimatedGradientTextProps extends BaseProps {
  colors?: string[];
  /** 1 周の秒数 */
  speed?: number;
  angle?: number;
}

/** 流れるグラデーション文字 */
export function AnimatedGradientText({
  children,
  as: Tag = "span",
  className,
  colors = ["#6366f1", "#ec4899", "#f59e0b"],
  speed = 6,
  angle = 90,
}: AnimatedGradientTextProps) {
  const reduced = useReducedMotion();
  return (
    <>
      <Tag className={cx("inline-block font-bold", className)}>
        <span
          data-gtx=""
          style={{
            ...clipText,
            backgroundImage: gradientCss(colors, angle),
            backgroundSize: "200% 100%",
            animationName: reduced ? undefined : "gtx-flow",
            animationDuration: `${speed}s`,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
          }}
        >
          {children}
        </span>
      </Tag>
      <style>{KEYFRAMES}</style>
    </>
  );
}

export interface AuroraTextProps extends BaseProps {
  colors?: string[];
  speed?: number;
}

/** オーロラ風に色がゆらぐ文字 */
export function AuroraText({
  children,
  as: Tag = "span",
  className,
  colors = ["#22d3ee", "#a78bfa", "#f472b6", "#34d399"],
  speed = 8,
}: AuroraTextProps) {
  const reduced = useReducedMotion();
  return (
    <>
      <Tag className={cx("relative inline-block font-bold", className)}>
        <span
          data-gtx=""
          style={{
            ...clipText,
            backgroundImage: gradientCss(colors, 135),
            backgroundSize: "200% 200%",
            animationName: reduced ? undefined : "gtx-aurora",
            animationDuration: `${speed}s`,
            animationTimingFunction: "ease-in-out",
            animationIterationCount: "infinite",
          }}
        >
          {children}
        </span>
      </Tag>
      <style>{KEYFRAMES}</style>
    </>
  );
}

export interface ShinyTextProps extends BaseProps {
  /** 光の帯の幅（%） */
  shimmerWidth?: number;
  baseColor?: string;
  shineColor?: string;
  speed?: number;
}

/** 光が横切る文字 */
export function ShinyText({
  children,
  as: Tag = "span",
  className,
  shimmerWidth = 20,
  baseColor = "#64748b",
  shineColor = "#ffffff",
  speed = 2.5,
}: ShinyTextProps) {
  const reduced = useReducedMotion();
  const half = Math.max(1, Math.min(45, shimmerWidth / 2));
  return (
    <>
      <Tag className={cx("inline-block", className)}>
        <span
          data-gtx=""
          style={{
            ...clipText,
            backgroundColor: baseColor,
            backgroundImage: `linear-gradient(110deg, ${baseColor} ${50 - half}%, ${shineColor} 50%, ${baseColor} ${50 + half}%)`,
            backgroundSize: "200% 100%",
            backgroundRepeat: "no-repeat",
            backgroundPosition: reduced ? "-50% 0" : undefined,
            animationName: reduced ? undefined : "gtx-shine",
            animationDuration: `${speed}s`,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
          }}
        >
          {children}
        </span>
      </Tag>
      <style>{KEYFRAMES}</style>
    </>
  );
}

export interface ColourfulTextProps extends BaseProps {
  palette?: string[];
  /** 色がずれる間隔（ミリ秒） */
  interval?: number;
}

/** 文字ごとに色が変わる文字 */
export function ColourfulText({
  children,
  as: Tag = "span",
  className,
  palette = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"],
  interval = 1200,
}: ColourfulTextProps) {
  const reduced = useReducedMotion();
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (reduced || interval <= 0) return;
    const id = window.setInterval(() => setOffset((o) => o + 1), interval);
    return () => window.clearInterval(id);
  }, [reduced, interval]);
  const chars = splitGraphemes(children);
  return (
    <Tag className={cx("inline-block font-bold", className)}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true" data-testid="colourful-chars">
        {chars.map((ch, i) => (
          <span
            key={i}
            data-gtx=""
            className="inline-block whitespace-pre"
            style={{
              color: colourAt(i, offset, palette),
              transition: "color 600ms ease",
            }}
          >
            {ch}
          </span>
        ))}
      </span>
    </Tag>
  );
}

export interface DiaTextRevealProps extends BaseProps {
  color?: string;
  bandColors?: string[];
  duration?: number;
  delay?: number;
  /** 表示範囲に入ってから走らせる（false なら描画直後） */
  startOnView?: boolean;
}

/** 光の帯が一度だけ走って現れる文字 */
export function DiaTextReveal({
  children,
  as: Tag = "span",
  className,
  color = "#0f172a",
  bandColors = ["#38bdf8", "#e879f9", "#fde047"],
  duration = 1.6,
  delay = 0,
  startOnView = true,
}: DiaTextRevealProps) {
  const reduced = useReducedMotion();
  const ref = useRef<Element | null>(null);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (started) return;
    const el = ref.current;
    if (!startOnView || !el || typeof IntersectionObserver === "undefined") {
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
  const band = bandColors.length ? bandColors : [color];
  const stops = band
    .map((c, i) => `${c} ${34 + (i * 6) / Math.max(1, band.length - 1)}%`)
    .join(", ");
  const style: CSSProperties = reduced
    ? { color }
    : {
        ...clipText,
        backgroundImage: `linear-gradient(90deg, ${color} 0%, ${color} 32%, ${stops}, transparent 42%, transparent 100%)`,
        backgroundSize: "300% 100%",
        backgroundPosition: "100% 0",
        animationName: started ? "gtx-dia" : undefined,
        animationDuration: `${duration}s`,
        animationDelay: `${delay}s`,
        animationTimingFunction: "cubic-bezier(.4,0,.2,1)",
        animationFillMode: "forwards",
      };
  return (
    <>
      <Tag
        ref={(el: Element | null) => {
          ref.current = el;
        }}
        className={cx("inline-block font-bold", className)}
      >
        <span data-gtx="" data-started={started || undefined} style={style}>
          {children}
        </span>
      </Tag>
      <style>{KEYFRAMES}</style>
    </>
  );
}

export interface StripedTextProps extends BaseProps {
  colors?: string[];
  /** 縞 1 周期の幅（px） */
  tile?: number;
  speed?: number;
}

/** 曲線の縞を文字の形に切り抜いて流す文字 */
export function StripedText({
  children,
  as: Tag = "span",
  className,
  colors = ["#0ea5e9", "#6366f1", "#d946ef", "#f43f5e"],
  tile = 80,
  speed = 4,
}: StripedTextProps) {
  const reduced = useReducedMotion();
  const height = Math.round(tile * 0.3);
  const name = `gtx-stripe-${tile}`;
  return (
    <>
      <Tag className={cx("inline-block font-black", className)}>
        <span
          data-gtx=""
          style={{
            ...clipText,
            backgroundColor: colors[0],
            backgroundImage: wavePatternSvg(colors, tile, height),
            backgroundSize: `${tile}px ${height}px`,
            backgroundRepeat: "repeat",
            animationName: reduced ? undefined : name,
            animationDuration: `${speed}s`,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
          }}
        >
          {children}
        </span>
      </Tag>
      <style>{`${KEYFRAMES}@keyframes ${name}{to{background-position:${tile}px 0}}`}</style>
    </>
  );
}
