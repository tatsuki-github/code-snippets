/**
 * SpinningText — 円周上に文字を並べてゆっくり回転させる飾り文字（バッジ・スクロール案内など）
 *
 * 設計参考: Magic UI Spinning Text
 * - 文字を書記素単位に分け、i 文字目を 360°×i/n だけ回して半径ぶん外へ出す（charTransform）。末尾に区切り（「・」など）を足すと 1 周がきれいにつながる
 * - 回転は CSS の @keyframes（transform: rotate）だけで行い JS のタイマーを使わない。reverse で逆回転、duration で 1 周の秒数
 * - 円周に並べた文字は aria-hidden、元の文字列を sr-only で 1 回だけ読ませる。中央に任意の要素（アイコンなど）を置ける
 * - prefers-reduced-motion では回さずに円形に並べた状態を静的に表示する
 */

import { ElementType, ReactNode } from "react";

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

/** i 文字目の角度（度） */
export const charAngle = (index: number, count: number) =>
  count > 0 ? (360 * index) / count : 0;

/** i 文字目を円周上へ置く transform（radius は em） */
export function charTransform(
  index: number,
  count: number,
  radius: number,
): string {
  return `translate(-50%, -50%) rotate(${charAngle(index, count).toFixed(3)}deg) translateY(-${radius}em)`;
}

export interface SpinningTextProps {
  children: string;
  /** 半径（em） */
  radius?: number;
  /** 1 周の秒数 */
  duration?: number;
  reverse?: boolean;
  /** 中央に置く要素 */
  center?: ReactNode;
  as?: ElementType;
  className?: string;
}

export function SpinningText({
  children,
  radius = 4,
  duration = 12,
  reverse = false,
  center,
  as: Tag = "div",
  className,
}: SpinningTextProps) {
  const chars = splitGraphemes(children);
  const size = `${radius * 2 + 1.5}em`;
  return (
    <>
      <Tag
        className={cx("relative inline-block", className)}
        style={{ width: size, height: size }}
      >
        <span className="sr-only">{children}</span>
        <span
          aria-hidden="true"
          data-spt-ring=""
          className="absolute inset-0"
          style={{
            animationName: "spt-spin",
            animationDuration: `${duration}s`,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
            animationDirection: reverse ? "reverse" : "normal",
          }}
        >
          {chars.map((ch, i) => (
            <span
              key={i}
              className="absolute left-1/2 top-1/2 inline-block whitespace-pre leading-none"
              style={{ transform: charTransform(i, chars.length, radius) }}
            >
              {ch}
            </span>
          ))}
        </span>
        {center != null && (
          <span className="absolute inset-0 flex items-center justify-center">
            {center}
          </span>
        )}
      </Tag>
      <style>{`@keyframes spt-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion: reduce){[data-spt-ring]{animation:none!important}}`}</style>
    </>
  );
}
