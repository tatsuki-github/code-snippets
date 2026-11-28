/**
 * LineShadowText — 斜線の縞でできた影が流れ続ける見出し文字
 *
 * 設計参考: Magic UI Line Shadow Text
 * - 同じ文字を後ろにもう 1 枚重ね、少しずらした位置に斜線（repeating-linear-gradient）を文字の形に切り抜いて影にする
 * - 縞の背景位置を @keyframes で動かして影を流す。縞の太さ・間隔・角度・ずれ量を指定できる（stripeBackground）
 * - 前の文字だけを読ませ、影の複製は aria-hidden（読み上げは 1 回）
 * - prefers-reduced-motion では影を動かさずに静止した斜線の影を表示する
 */

import { ElementType } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 斜線の縞の背景 */
export function stripeBackground(
  color: string,
  line = 2,
  gap = 4,
  angle = 45,
): string {
  return `repeating-linear-gradient(${angle}deg, ${color} 0 ${line}px, transparent ${line}px ${line + gap}px)`;
}

export interface LineShadowTextProps {
  children: string;
  shadowColor?: string;
  /** 影のずれ（em） */
  offset?: number;
  line?: number;
  gap?: number;
  /** 縞が 1 周する秒数 */
  speed?: number;
  as?: ElementType;
  className?: string;
}

export function LineShadowText({
  children,
  shadowColor = "#0f172a",
  offset = 0.06,
  line = 2,
  gap = 4,
  speed = 1.2,
  as: Tag = "span",
  className,
}: LineShadowTextProps) {
  const period = Math.max(1, Math.round((line + gap) * Math.SQRT2 * 10) / 10);
  const name = `lst-flow-${String(period).replace(".", "_")}`;
  return (
    <>
      <Tag className={cx("relative inline-block font-black", className)}>
        <span
          aria-hidden="true"
          data-lst-shadow=""
          className="pointer-events-none absolute left-0 top-0 select-none whitespace-pre"
          style={{
            transform: `translate(${offset}em, ${offset}em)`,
            backgroundImage: stripeBackground(shadowColor, line, gap),
            backgroundClip: "text",
            WebkitBackgroundClip: "text",
            color: "transparent",
            WebkitTextFillColor: "transparent",
            animationName: name,
            animationDuration: `${speed * 10}s`,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
          }}
        >
          {children}
        </span>
        <span className="relative whitespace-pre">{children}</span>
      </Tag>
      <style>{`@keyframes ${name}{to{background-position:${period * 10}px 0}}@media (prefers-reduced-motion: reduce){[data-lst-shadow]{animation:none!important}}`}</style>
    </>
  );
}
