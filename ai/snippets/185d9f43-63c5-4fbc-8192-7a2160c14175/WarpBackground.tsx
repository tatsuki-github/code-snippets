/**
 * WarpBackground — 中央のカードの周りに遠近の床・天井・壁を作り、その上を光の筋が奥から手前へ走る背景
 *
 * 設計参考: Magic UI Warp Background
 * - 枠に perspective を付け、上下左右の 4 枚の面を枠の辺を軸に 90 度倒して奥行きのあるトンネルにする
 * - 面の大きさはコンテナクエリ単位（cqw / cqh / cqmax）で決めるので、JS で寸法を測らない
 * - 光の筋の位置・遅れ・色相はシード付き乱数（warpBeams）で決め、升目の列にそろえて走らせる
 * - prefers-reduced-motion では光の筋を出さず、方眼の壁だけを表示する
 * - 装飾なので aria-hidden・pointer-events-none。子要素（カード）は中央に重ねる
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

/** シード付き乱数（mulberry32） */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 1 面ぶんの光の筋。位置（%）は beamSize の倍数（升目の列）にそろえる */
export function warpBeams(
  count: number,
  beamSize: number,
  maxDelay: number,
  seed: number,
) {
  const rand = seededRandom(seed);
  const lanes = Math.max(1, Math.floor(100 / beamSize));
  return Array.from({ length: Math.max(0, count) }, () => ({
    position: Math.floor(rand() * lanes) * beamSize,
    delay: +(rand() * maxDelay).toFixed(2),
    hue: Math.floor(rand() * 360),
    aspect: Math.round(4 + rand() * 6),
  }));
}

type Side = "top" | "bottom" | "left" | "right";

const SIDE_STYLE: Record<Side, CSSProperties> = {
  top: {
    top: 0,
    left: 0,
    width: "100cqw",
    height: "100cqmax",
    transformOrigin: "50% 0%",
    transform: "rotateX(-90deg)",
  },
  bottom: {
    bottom: 0,
    left: 0,
    width: "100cqw",
    height: "100cqmax",
    transformOrigin: "50% 100%",
    transform: "rotateX(90deg)",
  },
  left: {
    top: 0,
    left: 0,
    width: "100cqmax",
    height: "100cqh",
    transformOrigin: "0% 50%",
    transform: "rotateY(90deg)",
  },
  right: {
    top: 0,
    right: 0,
    width: "100cqmax",
    height: "100cqh",
    transformOrigin: "100% 50%",
    transform: "rotateY(-90deg)",
  },
};

export interface WarpBackgroundProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 遠近の強さ（px。小さいほど深く見える） */
  perspective?: number;
  beamsPerSide?: number;
  /** 光の筋の太さ（面の幅に対する %）。方眼の升目もこの大きさ */
  beamSize?: number;
  beamDuration?: number;
  beamDelayMax?: number;
  gridColor?: string;
  /** 光の彩度・明度（色相は筋ごとに変わる） */
  beamSaturation?: number;
  beamLightness?: number;
  seed?: number;
}

export function WarpBackground({
  children,
  className,
  style,
  perspective = 100,
  beamsPerSide = 3,
  beamSize = 5,
  beamDuration = 3,
  beamDelayMax = 3,
  gridColor = "rgb(148 163 184 / 0.35)",
  beamSaturation = 80,
  beamLightness = 60,
  seed = 11,
}: WarpBackgroundProps) {
  const reduced = useReducedMotion();
  const sides: Side[] = ["top", "bottom", "left", "right"];
  const layer = (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ perspective, containerType: "size" }}
    >
      <style>{`@keyframes warp-run-y{from{top:100%}to{top:-20%}}@keyframes warp-run-x{from{left:100%}to{left:-20%}}`}</style>
      {sides.map((side, si) => {
        const vertical = side === "top" || side === "bottom";
        // 奥 → 手前へ流す。下・右の面は座標の向きが逆なので逆再生する
        const reverse = side === "bottom" || side === "right";
        const cell = `${beamSize}%`;
        return (
          <div
            key={side}
            data-warp-side={side}
            className="absolute overflow-hidden"
            style={{
              ...SIDE_STYLE[side],
              backgroundImage: vertical
                ? `linear-gradient(to right, ${gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridColor} 1px, transparent 1px)`
                : `linear-gradient(to bottom, ${gridColor} 1px, transparent 1px), linear-gradient(to right, ${gridColor} 1px, transparent 1px)`,
              backgroundSize: vertical
                ? `${cell} ${beamSize}cqmax`
                : `${beamSize}cqmax ${cell}`,
            }}
          >
            {!reduced &&
              warpBeams(
                beamsPerSide,
                beamSize,
                beamDelayMax,
                seed + si * 101,
              ).map((b, i) => {
                const color = `hsl(${b.hue} ${beamSaturation}% ${beamLightness}%)`;
                const beamStyle: CSSProperties = vertical
                  ? {
                      top: "100%",
                      left: `${b.position}%`,
                      width: `${beamSize}%`,
                      height: `${beamSize * b.aspect * 0.5}%`,
                      background: `linear-gradient(to bottom, transparent, ${color}, transparent)`,
                    }
                  : {
                      left: "100%",
                      top: `${b.position}%`,
                      height: `${beamSize}%`,
                      width: `${beamSize * b.aspect * 0.5}%`,
                      background: `linear-gradient(to right, transparent, ${color}, transparent)`,
                    };
                return (
                  <div
                    key={i}
                    data-warp-beam=""
                    className="absolute"
                    style={{
                      ...beamStyle,
                      animationName: vertical ? "warp-run-y" : "warp-run-x",
                      animationDuration: `${beamDuration}s`,
                      animationDelay: `${b.delay}s`,
                      animationTimingFunction: "linear",
                      animationIterationCount: "infinite",
                      animationDirection: reverse ? "reverse" : "normal",
                    }}
                  />
                );
              })}
          </div>
        );
      })}
    </div>
  );
  const motion = reduced ? "reduce" : "full";
  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={motion}
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={style}
      >
        {layer}
      </div>
    );
  }
  return (
    <div
      data-motion={motion}
      className={cx(
        "relative overflow-hidden rounded-xl border border-slate-200 p-14 sm:p-20",
        className,
      )}
      style={style}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {layer}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
