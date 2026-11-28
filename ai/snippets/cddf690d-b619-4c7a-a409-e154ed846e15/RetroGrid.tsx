/**
 * RetroGrid — 床に敷いた方眼が奥（地平線）へ向かって流れ続ける、遠近感のあるレトロな背景
 *
 * 設計参考: Magic UI Retro Grid
 * - perspective を付けた枠の中で、方眼を描いた面を rotateX で寝かせ、background-position を動かして流す（JS なし）
 * - 地平線側は mask でフェードさせ、奥の線が詰まって見えるのを隠す
 * - 速さは「1 升進むのにかかる秒数」で指定する（升目の大きさを変えても体感速度が同じ）
 * - prefers-reduced-motion では流さずに止めた方眼だけを見せる。装飾なので aria-hidden・pointer-events-none
 */

import { CSSProperties, ReactNode, useEffect, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** 方眼の線（縦横）の background-image */
export const gridLines = (color: string, width = 1) =>
  `linear-gradient(to right, ${color} ${width}px, transparent ${width}px), linear-gradient(to bottom, ${color} ${width}px, transparent ${width}px)`;

/** 床の角度を 0〜89 度に収める */
export const clampAngle = (deg: number) => Math.min(89, Math.max(0, deg));

export interface RetroGridProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 床の傾き（度） */
  angle?: number;
  /** 升目の大きさ（px） */
  cellSize?: number;
  lineColor?: string;
  /** 1 升進むのにかかる秒数 */
  speed?: number;
  opacity?: number;
}

export function RetroGrid({
  children,
  className,
  style,
  angle = 65,
  cellSize = 60,
  lineColor = "rgb(148 163 184 / 0.6)",
  speed = 1.2,
  opacity = 0.6,
}: RetroGridProps) {
  const reduced = useReducedMotion();
  const name = `retro-grid-${cellSize}`;
  const layer = (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ perspective: 200, opacity }}
    >
      <style>{`@keyframes ${name}{from{background-position:0 0}to{background-position:0 ${cellSize}px}}`}</style>
      <div
        className="absolute inset-0"
        style={{
          transform: `rotateX(${clampAngle(angle)}deg)`,
          transformOrigin: "50% 100%",
        }}
      >
        <div
          data-retro-grid=""
          className="absolute"
          style={{
            left: "-50%",
            width: "200%",
            height: "300vh",
            bottom: 0,
            backgroundImage: gridLines(lineColor),
            backgroundSize: `${cellSize}px ${cellSize}px`,
            animationName: reduced ? undefined : name,
            animationDuration: `${speed}s`,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
          }}
        />
      </div>
    </div>
  );
  // 地平線（上側）を消すフェード
  const mask = {
    maskImage: "linear-gradient(to top, #000 20%, transparent 85%)",
    WebkitMaskImage: "linear-gradient(to top, #000 20%, transparent 85%)",
  };
  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={reduced ? "reduce" : "full"}
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={{ ...style, ...mask }}
      >
        {layer}
      </div>
    );
  }
  return (
    <div
      data-motion={reduced ? "reduce" : "full"}
      className={cx("relative overflow-hidden", className)}
      style={style}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={mask}
      >
        {layer}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
