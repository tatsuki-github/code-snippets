/**
 * SparklesText — 文字の周りに小さなきらめきが出ては消える飾り文字
 *
 * 設計参考: Magic UI Sparkles Text
 * - きらめきは「位置（%）・色・大きさ・遅れ」を持つ小さな SVG の星。一定間隔で一番古いものを新しい位置に置き直す（createSparkle）
 * - 乱数は useEffect の中でだけ使うので、SSR の初回描画とずれない（初回はきらめき無し）。タイマーは破棄時に必ず解除する
 * - 文字そのものは分割せずそのまま読ませ、きらめきは装飾として aria-hidden
 * - prefers-reduced-motion ではきらめきを動かさず、決まった位置に静止した星を表示する
 */

import { ElementType, useEffect, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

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

export interface Sparkle {
  id: number;
  /** 横位置（%） */
  x: number;
  /** 縦位置（%） */
  y: number;
  color: string;
  scale: number;
  /** 出るまでの遅れ（秒） */
  delay: number;
}

/** 乱数から 1 つのきらめきを作る（文字の外側に少しはみ出す範囲に置く） */
export function createSparkle(
  id: number,
  colors: string[],
  rand: () => number = Math.random,
): Sparkle {
  const palette = colors.length ? colors : ["#facc15"];
  return {
    id,
    x: Math.round((rand() * 110 - 5) * 10) / 10,
    y: Math.round((rand() * 110 - 5) * 10) / 10,
    color: palette[Math.floor(rand() * palette.length) % palette.length],
    scale: Math.round((0.5 + rand() * 0.8) * 100) / 100,
    delay: Math.round(rand() * 0.6 * 100) / 100,
  };
}

/** 動きを減らす設定のときの静止したきらめき */
export const STATIC_SPARKLES: Omit<Sparkle, "color">[] = [
  { id: -1, x: -2, y: 8, scale: 0.8, delay: 0 },
  { id: -2, x: 96, y: 14, scale: 1, delay: 0 },
  { id: -3, x: 48, y: 92, scale: 0.6, delay: 0 },
];

const STAR =
  "M12 0C12.7 6.4 17.6 11.3 24 12C17.6 12.7 12.7 17.6 12 24C11.3 17.6 6.4 12.7 0 12C6.4 11.3 11.3 6.4 12 0Z";

function Star({
  s,
  color,
  animate,
}: {
  s: Omit<Sparkle, "color">;
  color: string;
  animate: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="pointer-events-none absolute"
      style={{
        left: `${s.x}%`,
        top: `${s.y}%`,
        width: `${0.55 * s.scale}em`,
        height: `${0.55 * s.scale}em`,
        transform: "translate(-50%, -50%)",
        ...(animate
          ? {
              animationName: "spk-pop",
              animationDuration: "0.9s",
              animationDelay: `${s.delay}s`,
              animationFillMode: "both",
              animationTimingFunction: "ease-in-out",
            }
          : null),
      }}
    >
      <path d={STAR} fill={color} />
    </svg>
  );
}

export interface SparklesTextProps {
  children: string;
  colors?: string[];
  /** 同時に出ているきらめきの数 */
  count?: number;
  /** 1 つ置き直す間隔（ミリ秒） */
  interval?: number;
  as?: ElementType;
  className?: string;
}

export function SparklesText({
  children,
  colors = ["#facc15", "#f472b6", "#a78bfa"],
  count = 8,
  interval = 350,
  as: Tag = "span",
  className,
}: SparklesTextProps) {
  const reduced = useReducedMotion();
  const [sparkles, setSparkles] = useState<Sparkle[]>([]);
  const colorsKey = colors.join(",");

  useEffect(() => {
    if (reduced) {
      setSparkles([]);
      return;
    }
    const palette = colorsKey.split(",").filter(Boolean);
    let next = 0;
    setSparkles(
      Array.from({ length: count }, () => createSparkle(next++, palette)),
    );
    const id = window.setInterval(
      () => {
        setSparkles((list) => [
          ...list.slice(1),
          createSparkle(next++, palette),
        ]);
      },
      Math.max(50, interval),
    );
    return () => window.clearInterval(id);
  }, [reduced, count, interval, colorsKey]);

  return (
    <>
      <Tag className={cx("relative inline-block font-bold", className)}>
        <span className="relative z-10">{children}</span>
        <span aria-hidden="true" data-spk="" className="absolute inset-0">
          {reduced
            ? STATIC_SPARKLES.map((s, i) => (
                <Star
                  key={s.id}
                  s={s}
                  color={colors[i % Math.max(1, colors.length)] ?? "#facc15"}
                  animate={false}
                />
              ))
            : sparkles.map((s) => (
                <Star key={s.id} s={s} color={s.color} animate />
              ))}
        </span>
      </Tag>
      <style>{`@keyframes spk-pop{0%{opacity:0;scale:0;rotate:0deg}50%{opacity:1;scale:1;rotate:90deg}100%{opacity:0;scale:0;rotate:180deg}}@media (prefers-reduced-motion: reduce){[data-spk] svg{animation:none!important;opacity:1}}`}</style>
    </>
  );
}
