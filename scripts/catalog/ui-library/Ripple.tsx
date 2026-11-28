/**
 * Ripple — 中心から同心円が順番に脈打つ背景（音声入力中・接続待ち・ヒーローの奥行き）
 *
 * 設計参考: Magic UI Ripple
 * - 円の大きさ・濃さ・遅れを rippleCircles で計算し、外側ほど薄く・少し遅れて拡大縮小する（JS のタイマーなし）
 * - 円の数・最初の大きさ・間隔・線と塗りの色を props で変えられる
 * - prefers-reduced-motion では脈打たせずに同心円だけを表示する
 * - 装飾なので aria-hidden・pointer-events-none。子要素ありなら中央に中身を重ねる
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

/** 同心円の大きさ・不透明度・遅れ（秒）。外側ほど大きく薄い */
export function rippleCircles(
  count: number,
  baseSize: number,
  step: number,
  baseOpacity: number,
) {
  return Array.from({ length: Math.max(0, count) }, (_, i) => ({
    size: baseSize + i * step,
    opacity: +Math.max(
      0,
      baseOpacity - i * (baseOpacity / Math.max(1, count)),
    ).toFixed(3),
    delay: +(i * 0.06).toFixed(2),
  }));
}

export interface RippleProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  count?: number;
  /** 一番内側の円の直径（px） */
  baseSize?: number;
  /** 円ごとの直径の増分（px） */
  step?: number;
  baseOpacity?: number;
  borderColor?: string;
  fillColor?: string;
  /** 1 回の脈にかける秒数 */
  duration?: number;
}

export function Ripple({
  children,
  className,
  style,
  count = 8,
  baseSize = 200,
  step = 70,
  baseOpacity = 0.24,
  borderColor = "rgb(148 163 184)",
  fillColor = "rgb(148 163 184 / 0.25)",
  duration = 2,
}: RippleProps) {
  const reduced = useReducedMotion();
  const layer = (
    <div className="absolute inset-0">
      <style>{`@keyframes ripple-pulse{0%,100%{transform:translate(-50%,-50%) scale(1)}50%{transform:translate(-50%,-50%) scale(0.9)}}`}</style>
      {rippleCircles(count, baseSize, step, baseOpacity).map((c, i) => (
        <div
          key={i}
          data-ripple-circle=""
          className="absolute left-1/2 top-1/2 rounded-full"
          style={{
            width: c.size,
            height: c.size,
            opacity: c.opacity,
            transform: "translate(-50%, -50%) scale(1)",
            border: `1px solid ${borderColor}`,
            backgroundColor: fillColor,
            boxShadow: "0 0 12px rgb(0 0 0 / 0.08)",
            animationName: reduced ? undefined : "ripple-pulse",
            animationDuration: `${duration}s`,
            animationDelay: `${c.delay}s`,
            animationTimingFunction: "ease",
            animationIterationCount: "infinite",
          }}
        />
      ))}
    </div>
  );
  const fade = {
    maskImage: "linear-gradient(to bottom, #fff, transparent)",
    WebkitMaskImage: "linear-gradient(to bottom, #fff, transparent)",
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
        style={{ ...fade, ...style }}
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
        style={fade}
      >
        {layer}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
