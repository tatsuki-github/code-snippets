/**
 * Text3DFlip — ホバーすると文字が 1 文字ずつ 3D で回転し、裏側の文字に入れ替わる文字
 *
 * 設計参考: Magic UI Text 3D Flip
 * - 表と裏の文字列を書記素単位で 1 対 1 に組にし（短い方は空白で埋める: pairChars）、各文字を表裏 2 面の立方体の板として描く
 * - ホバーで左から順に遅らせて rotateX(±180°) する。リンクやボタンの中で使うときは flipped にホバー・フォーカス状態を渡す
 * - 文字の幅は表裏の広い方に合わせる（同じグリッドのセルに重ねる）ので、回転中に横幅がぶれない
 * - 見た目は aria-hidden、表の文字列を sr-only で 1 回だけ読ませる（裏の文字は装飾として扱う）
 * - prefers-reduced-motion では回転アニメーションをせず、ホバー時に瞬時に入れ替える
 */

import { ElementType, useEffect, useState } from "react";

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

/** 表と裏の文字を 1 対 1 に組にする（足りない側は空白） */
export function pairChars(
  front: string,
  back: string,
): { front: string; back: string }[] {
  const a = splitGraphemes(front);
  const b = splitGraphemes(back);
  const n = Math.max(a.length, b.length);
  return Array.from({ length: n }, (_, i) => ({
    front: a[i] ?? " ",
    back: b[i] ?? " ",
  }));
}

export interface Text3DFlipProps {
  children: string;
  /** 裏側の文字（省略時は表と同じ文字が回って戻ってくる） */
  flipText?: string;
  /** 外から状態を決める（省略時はホバーで切り替え） */
  flipped?: boolean;
  direction?: "up" | "down";
  /** 1 文字ごとの遅れ（秒） */
  stagger?: number;
  duration?: number;
  as?: ElementType;
  className?: string;
  backClassName?: string;
}

export function Text3DFlip({
  children,
  flipText,
  flipped,
  direction = "up",
  stagger = 0.04,
  duration = 0.5,
  as: Tag = "span",
  className,
  backClassName = "text-indigo-600",
}: Text3DFlipProps) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState(false);
  const on = flipped ?? hover;
  const pairs = pairChars(children, flipText ?? children);
  const angle = direction === "up" ? -180 : 180;
  return (
    <Tag
      className={cx("inline-block", className)}
      data-flipped={on ? "" : undefined}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span className="sr-only">{children}</span>
      <span
        aria-hidden="true"
        className="inline-flex"
        style={{ perspective: "800px" }}
      >
        {pairs.map((p, i) => (
          <span
            key={i}
            className="relative inline-grid whitespace-pre"
            style={{
              transformStyle: "preserve-3d",
              transform: on ? `rotateX(${angle}deg)` : "rotateX(0deg)",
              transition: reduced
                ? "none"
                : `transform ${duration}s cubic-bezier(.4,.2,.2,1) ${(on ? i : pairs.length - 1 - i) * stagger}s`,
            }}
          >
            <span
              className="col-start-1 row-start-1"
              style={{
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
              }}
            >
              {p.front}
            </span>
            <span
              className={cx("col-start-1 row-start-1", backClassName)}
              style={{
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
                transform: `rotateX(${-angle}deg)`,
              }}
            >
              {p.back}
            </span>
          </span>
        ))}
      </span>
    </Tag>
  );
}
