/**
 * TextHoverEffect — 大きな文字の輪郭が線で描かれ、ホバーした位置の周りだけ輪郭にグラデーションが付く SVG 文字
 *
 * 設計参考: Aceternity Text Hover Effect
 * - 1 枚目は輪郭を stroke-dashoffset で描き込む（初回のみ）。2 枚目は色のグラデーションで塗った輪郭を、ポインタ位置を中心とした放射状のマスクで部分的に見せる
 * - ポインタ位置は SVG の大きさに対する %（pointerToPercent）で持ち、マスクの中心に使う。離れると色の輪郭を消す
 * - 文字の大きさは全角 1em・半角約 0.6em の見積もりから viewBox（300×100）に収まるように決める（日本語でもはみ出さない）
 * - SVG は role="img" と aria-label で元の文字列を 1 回だけ読ませる
 * - prefers-reduced-motion では輪郭を描くアニメーションをせず、最初から描き終えた状態で表示する
 */

import { ElementType, PointerEvent, useId, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** ポインタ位置を要素の大きさに対する %（0〜100）に変換 */
export function pointerToPercent(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { cx: number; cy: number } {
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  return {
    cx: rect.width > 0 ? clamp(((clientX - rect.left) / rect.width) * 100) : 50,
    cy:
      rect.height > 0 ? clamp(((clientY - rect.top) / rect.height) * 100) : 50,
  };
}

/** viewBox 300×100 に収まる文字の大きさ */
export function fitFontSize(text: string, width = 300, height = 100): number {
  let em = 0;
  for (const ch of Array.from(text))
    em += /\s/.test(ch) ? 0.3 : /[\x21-\x7e]/.test(ch) ? 0.62 : 1;
  return Math.round(Math.min(height * 0.7, (width * 0.9) / Math.max(1, em)));
}

export interface TextHoverEffectProps {
  text: string;
  colors?: string[];
  /** 輪郭を描く秒数 */
  duration?: number;
  as?: ElementType;
  className?: string;
}

export function TextHoverEffect({
  text,
  colors = ["#eab308", "#ef4444", "#3b82f6", "#06b6d4", "#8b5cf6"],
  duration = 4,
  as: Tag = "div",
  className,
}: TextHoverEffectProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gradId = `thf-grad-${uid}`;
  const maskGradId = `thf-mg-${uid}`;
  const maskId = `thf-mask-${uid}`;
  const [pos, setPos] = useState<{ cx: number; cy: number } | null>(null);
  const fontSize = fitFontSize(text);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    setPos(
      pointerToPercent(
        e.clientX,
        e.clientY,
        e.currentTarget.getBoundingClientRect(),
      ),
    );
  };

  const common = {
    x: "50%",
    y: "50%",
    textAnchor: "middle" as const,
    dominantBaseline: "middle" as const,
    fontSize,
    fontWeight: 800,
    strokeWidth: 0.4,
    fill: "transparent",
  };

  return (
    <>
      <Tag className={cx("w-full", className)}>
        <svg
          role="img"
          aria-label={text}
          viewBox="0 0 300 100"
          className="h-auto w-full select-none"
          onPointerMove={onMove}
          onPointerLeave={() => setPos(null)}
          data-hovered={pos ? "" : undefined}
        >
          <defs>
            <linearGradient
              id={gradId}
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="300"
              y2="0"
            >
              {colors.map((c, i) => (
                <stop
                  key={i}
                  offset={`${colors.length > 1 ? (i / (colors.length - 1)) * 100 : 0}%`}
                  stopColor={c}
                />
              ))}
            </linearGradient>
            <radialGradient
              id={maskGradId}
              gradientUnits="userSpaceOnUse"
              cx={`${pos?.cx ?? 50}%`}
              cy={`${pos?.cy ?? 50}%`}
              r="25%"
            >
              <stop offset="0%" stopColor="white" />
              <stop offset="100%" stopColor="black" />
            </radialGradient>
            <mask id={maskId}>
              <rect
                x="0"
                y="0"
                width="100%"
                height="100%"
                fill={`url(#${maskGradId})`}
              />
            </mask>
          </defs>
          <text
            {...common}
            stroke="#cbd5e1"
            style={{ opacity: pos ? 0.7 : 0, transition: "opacity 0.3s" }}
          >
            {text}
          </text>
          <text
            {...common}
            data-thf-draw=""
            stroke="#94a3b8"
            strokeDasharray={1000}
            style={{
              animationName: "thf-draw",
              animationDuration: `${duration}s`,
              animationTimingFunction: "ease-in-out",
              animationFillMode: "both",
            }}
          >
            {text}
          </text>
          <text
            {...common}
            stroke={`url(#${gradId})`}
            mask={`url(#${maskId})`}
            strokeWidth={0.6}
            style={{ opacity: pos ? 1 : 0, transition: "opacity 0.3s" }}
          >
            {text}
          </text>
        </svg>
      </Tag>
      <style>{`@keyframes thf-draw{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}@media (prefers-reduced-motion: reduce){[data-thf-draw]{animation:none!important;stroke-dashoffset:0!important}}`}</style>
    </>
  );
}
