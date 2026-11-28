/**
 * ComicText — 漫画の擬音のような太い縁取り・ドット柄・弾む登場の文字
 *
 * 設計参考: Magic UI Comic Text
 * - 塗りはドット柄（radial-gradient）を文字の形に切り抜き、縁取りは -webkit-text-stroke、黒い落ち影は filter: drop-shadow で付ける
 * - 登場は少し傾いた状態から大きく弾んで落ち着く @keyframes（表示範囲に入ったら 1 回だけ）
 * - 文字はそのまま 1 要素で描くので読み上げは元の文字列のまま。日本語はゴシックの極太で崩れない
 * - prefers-reduced-motion では弾ませずに最終の姿勢で表示する
 */

import { CSSProperties, ElementType, useEffect, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** ドット柄の背景（塗り色の上に水玉を重ねる） */
export function dotPattern(
  fill: string,
  dot: string,
  size = 8,
): Pick<
  CSSProperties,
  "backgroundColor" | "backgroundImage" | "backgroundSize"
> {
  return {
    backgroundColor: fill,
    backgroundImage: `radial-gradient(circle at center, ${dot} 0 ${Math.max(1, size * 0.22)}px, transparent ${Math.max(1.5, size * 0.26)}px)`,
    backgroundSize: `${size}px ${size}px`,
  };
}

export interface ComicTextProps {
  children: string;
  fill?: string;
  dotColor?: string;
  strokeColor?: string;
  /** 縁取りの太さ（em） */
  stroke?: number;
  /** 傾き（度） */
  tilt?: number;
  startOnView?: boolean;
  as?: ElementType;
  className?: string;
}

export function ComicText({
  children,
  fill = "#facc15",
  dotColor = "#f97316",
  strokeColor = "#111827",
  stroke = 0.05,
  tilt = -6,
  startOnView = true,
  as: Tag = "span",
  className,
}: ComicTextProps) {
  const ref = useRef<Element | null>(null);
  const [play, setPlay] = useState(!startOnView);
  useEffect(() => {
    if (play) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setPlay(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setPlay(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [play]);

  return (
    <>
      <Tag
        ref={(el: Element | null) => {
          ref.current = el;
        }}
        className={cx(
          "inline-block select-none font-black uppercase leading-none tracking-wide",
          className,
        )}
        style={{ transform: `rotate(${tilt}deg)` }}
      >
        <span
          data-cmt=""
          data-playing={play || undefined}
          className="inline-block"
          style={{
            ...dotPattern(fill, dotColor),
            fontFamily:
              '"Bangers", "Comic Sans MS", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif',
            backgroundClip: "text",
            WebkitBackgroundClip: "text",
            color: "transparent",
            WebkitTextFillColor: "transparent",
            WebkitTextStroke: `${stroke}em ${strokeColor}`,
            paintOrder: "stroke fill",
            filter: `drop-shadow(0.06em 0.06em 0 ${strokeColor})`,
            opacity: play ? undefined : 0,
            animationName: play ? "cmt-pop" : undefined,
            animationDuration: "0.7s",
            animationTimingFunction: "cubic-bezier(.3,1.4,.5,1)",
            animationFillMode: "both",
          }}
        >
          {children}
        </span>
      </Tag>
      <style>{`@keyframes cmt-pop{0%{opacity:0;transform:scale(0.3) rotate(-12deg)}55%{opacity:1;transform:scale(1.18) rotate(4deg)}75%{transform:scale(0.94) rotate(-2deg)}100%{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-cmt]{animation:none!important;opacity:1!important}}`}</style>
    </>
  );
}
