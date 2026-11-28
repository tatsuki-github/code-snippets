/**
 * Burger — ハンバーガー（≡）と ×（閉じる）がアニメーションで入れ替わるメニューボタン
 *
 * 設計参考: Mantine Burger
 * - 3 本線の上下を中央へ寄せて ±45° 回し、中央線を消して × にする（CSS transform と transition だけ）
 * - aria-expanded で開閉状態、aria-controls で開く先のメニューを伝える。名前（aria-label）は状態で変えない
 * - size / lineSize / color / transitionDuration を指定できる。prefers-reduced-motion では動かさず切り替える
 * - 線は装飾なので aria-hidden。押しやすいよう線の外側にも余白を取る
 */

import { ButtonHTMLAttributes, CSSProperties } from "react";

/** アイコンの高さ（幅の 3/4） */
export const burgerHeight = (size: number) => Math.round(size * 0.75);

/** 3 本の線それぞれの transform と opacity（height はアイコンの高さ） */
export function burgerLines(opened: boolean, height: number, lineSize: number) {
  const gap = (height - lineSize) / 2; // 上（下）の線の中心から中央線の中心まで
  return {
    top: { transform: opened ? `translateY(${gap}px) rotate(45deg)` : "none" },
    middle: {
      opacity: opened ? 0 : 1,
      transform: opened ? "scaleX(0.2)" : "none",
    },
    bottom: {
      transform: opened ? `translateY(${-gap}px) rotate(-45deg)` : "none",
    },
  } satisfies Record<string, CSSProperties>;
}

export interface BurgerProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "color"
> {
  opened: boolean;
  /** 線の幅（px） */
  size?: number;
  lineSize?: number;
  color?: string;
  transitionDuration?: number;
}

export function Burger({
  opened,
  size = 22,
  lineSize = 2,
  color = "currentColor",
  transitionDuration = 250,
  "aria-label": ariaLabel = "メニュー",
  className = "",
  type = "button",
  ...rest
}: BurgerProps) {
  const height = burgerHeight(size);
  const lines = burgerLines(opened, height, lineSize);
  const line: CSSProperties = {
    position: "absolute",
    left: 0,
    width: size,
    height: lineSize,
    borderRadius: lineSize,
    background: color,
    transitionProperty: "transform, opacity",
    transitionDuration: `${transitionDuration}ms`,
    transitionTimingFunction: "ease",
  };
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      aria-expanded={opened}
      data-opened={opened || undefined}
      className={`inline-flex items-center justify-center rounded-md p-2 text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${className}`}
      {...rest}
    >
      <span
        aria-hidden="true"
        className="relative block"
        style={{ width: size, height }}
      >
        <span
          className="motion-reduce:!transition-none"
          style={{ ...line, top: 0, ...lines.top }}
        />
        <span
          className="motion-reduce:!transition-none"
          style={{ ...line, top: (height - lineSize) / 2, ...lines.middle }}
        />
        <span
          className="motion-reduce:!transition-none"
          style={{ ...line, top: height - lineSize, ...lines.bottom }}
        />
      </span>
    </button>
  );
}
