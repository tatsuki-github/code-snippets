/**
 * Marquee — ロゴ・お知らせを横（縦）に途切れなく流し続ける表示（導入企業ロゴ・ニュースティッカー）
 *
 * 設計参考: Chakra UI Marquee, Mantine Marquee, Magic UI Marquee
 * - 中身を 2 回並べ、CSS アニメーションで半分だけ動かして継ぎ目なくループする（JS のタイマーなし）
 * - 速度は「1 秒あたりの px」で指定し、中身の幅から周期を計算する（中身が増えても速さが変わらない）
 * - ホバー・フォーカス中は止める（pauseOnHover）。prefers-reduced-motion では流さずに折り返して並べる
 * - 複製した側は aria-hidden（読み上げが 2 回にならない）。WCAG 2.2.2 のため停止ボタンも出せる（pauseButton）
 */

import { ReactNode, useEffect, useRef, useState } from "react";

interface MarqueeProps {
  children: ReactNode;
  "aria-label"?: string;
  /** px / 秒 */
  speed?: number;
  direction?: "left" | "right" | "up" | "down";
  pauseOnHover?: boolean;
  pauseButton?: boolean;
  gap?: number;
  className?: string;
}

/** 中身の長さと速度から 1 周の秒数 */
export const durationFor = (length: number, speed: number) => (speed > 0 && length > 0 ? length / speed : 0);

export function Marquee({ children, "aria-label": ariaLabel, speed = 40, direction = "left", pauseOnHover = true, pauseButton = false, gap = 32, className = "" }: MarqueeProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [length, setLength] = useState(0);
  const [userPaused, setUserPaused] = useState(false); // 停止ボタン
  const [hovered, setHovered] = useState(false); // ホバー・フォーカス中
  const paused = userPaused || hovered;
  const vertical = direction === "up" || direction === "down";

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const measure = () => setLength((vertical ? el.offsetHeight : el.offsetWidth) + gap);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [vertical, gap]);

  const reverse = direction === "right" || direction === "down";
  const duration = durationFor(length, speed);
  // 間隔ごとに別名にする（同じ名前の @keyframes は最後の定義で上書きされるため）
  const name = `${vertical ? "marquee-y" : "marquee-x"}-${gap}`;
  // animation の一括指定と animationPlayState を混ぜると React が警告するので、個別に指定する
  const track = {
    animationName: duration ? name : undefined,
    animationDuration: `${duration}s`,
    animationTimingFunction: "linear",
    animationIterationCount: "infinite",
    animationDirection: reverse ? "reverse" : "normal",
    animationPlayState: paused ? "paused" : "running",
    gap,
  } as const;
  const group = ["flex shrink-0", vertical ? "flex-col" : "flex-row items-center"].join(" ");

  return (
    <div role="region" aria-label={ariaLabel} className={["group relative overflow-hidden", className].join(" ")}>
      <style>{`@keyframes ${name}{to{transform:${vertical ? "translateY" : "translateX"}(calc(-50% - ${gap / 2}px))}}@media (prefers-reduced-motion: reduce){[data-marquee-track]{animation:none!important;flex-wrap:wrap}[data-marquee-clone]{display:none!important}}`}</style>
      <div
        data-marquee-track=""
        style={track}
        onMouseEnter={() => pauseOnHover && setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        className={["flex w-max", vertical ? "flex-col" : "flex-row"].join(" ")}
      >
        <div ref={contentRef} className={group} style={{ gap }}>
          {children}
        </div>
        <div data-marquee-clone="" aria-hidden className={group} style={{ gap }}>
          {children}
        </div>
      </div>
      {pauseButton && (
        <button
          type="button"
          aria-pressed={userPaused}
          onClick={() => setUserPaused((p) => !p)}
          className="absolute right-1 top-1 rounded bg-white/90 px-2 py-0.5 text-xs text-slate-700 shadow"
        >
          {userPaused ? "再生" : "停止"}
        </button>
      )}
    </div>
  );
}
