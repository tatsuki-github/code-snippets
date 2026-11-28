/**
 * Swap — 押すたびに 2 つの中身（オン／オフ）を回転・反転・フェードで入れ替えるトグルボタン
 *
 * 設計参考: daisyUI Swap
 * - 例: 音量アイコン（ミュート）、昼夜（テーマ）、ハンバーガー ↔ ×。button + aria-pressed のトグルとして読み上げる
 * - ラベル（aria-label）は状態で変えず固定にし、状態は aria-pressed で伝える（「ミュート 押されています」）
 * - 2 つの中身を同じマスに重ね、見えない側は aria-hidden + opacity 0。変形は純粋関数 swapTransform で決める
 * - prefers-reduced-motion では動きを止めて即座に切り替える（motion-reduce:transition-none）
 */

import { ReactNode, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type SwapEffect = "rotate" | "flip" | "fade";

/** 各面の transform。side は "on" / "off"、active はその面が現在表示中か */
export function swapTransform(
  effect: SwapEffect,
  side: "on" | "off",
  active: boolean,
): string {
  if (effect === "fade") return active ? "scale(1)" : "scale(0.85)";
  if (effect === "flip") {
    // 見えない面は裏返しておく（backface-visibility: hidden で裏は描かれない）
    if (active) return "rotateY(0deg)";
    return side === "on" ? "rotateY(-180deg)" : "rotateY(180deg)";
  }
  if (active) return "rotate(0deg)";
  return side === "on" ? "rotate(-45deg)" : "rotate(45deg)";
}

export interface SwapProps {
  /** オンのときに見せる中身 */
  onContent: ReactNode;
  /** オフのときに見せる中身 */
  offContent: ReactNode;
  on?: boolean;
  defaultOn?: boolean;
  onChange?: (on: boolean) => void;
  effect?: SwapEffect;
  /** 状態によらない固定のラベル（例: 「ミュート」） */
  "aria-label": string;
  disabled?: boolean;
  /** 切り替えの時間（ms） */
  duration?: number;
  className?: string;
}

export function Swap({
  onContent,
  offContent,
  on,
  defaultOn = false,
  onChange,
  effect = "rotate",
  "aria-label": ariaLabel,
  disabled,
  duration = 300,
  className,
}: SwapProps) {
  const [inner, setInner] = useState(defaultOn);
  const isOn = on ?? inner;

  function toggle() {
    const next = !isOn;
    if (on === undefined) setInner(next);
    onChange?.(next);
  }

  const face = (side: "on" | "off", content: ReactNode) => {
    const active = (side === "on") === isOn;
    return (
      <span
        aria-hidden={active ? undefined : true}
        data-swap-face={side}
        className="col-start-1 row-start-1 flex items-center justify-center transition-[transform,opacity] ease-out motion-reduce:transition-none"
        style={{
          transform: swapTransform(effect, side, active),
          opacity: effect === "flip" ? 1 : active ? 1 : 0,
          backfaceVisibility: effect === "flip" ? "hidden" : undefined,
          WebkitBackfaceVisibility: effect === "flip" ? "hidden" : undefined,
          transitionDuration: `${duration}ms`,
        }}
      >
        {content}
      </span>
    );
  };

  return (
    <button
      type="button"
      aria-pressed={isOn}
      aria-label={ariaLabel}
      disabled={disabled}
      data-state={isOn ? "on" : "off"}
      onClick={toggle}
      className={cx(
        "inline-grid cursor-pointer select-none place-items-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      style={effect === "flip" ? { perspective: 400 } : undefined}
    >
      {face("on", onContent)}
      {face("off", offContent)}
    </button>
  );
}
