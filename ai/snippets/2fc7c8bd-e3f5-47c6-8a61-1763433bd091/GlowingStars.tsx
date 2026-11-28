/**
 * GlowingStars — 星を格子に並べ、ときどき数個が光り、カードにホバー（フォーカス）すると全部が順に光る装飾
 *
 * 設計参考: Aceternity Glowing Background Stars Card
 * - GlowingStars は星の格子だけ（背景として単独でも使える）。active で全部を光らせ、遅れは列ごとにずらす
 * - 待機中は数秒ごとに pickStars で選んだ数個だけ光らせる。タイマーはタブ非表示・reduced-motion では回さない
 * - GlowingStarsCard はホバーに加えて :focus-within でも光らせる（キーボードで中のリンクに来たときも同じ見た目）
 * - 星の格子は aria-hidden・pointer-events-none。タイトルと説明は普通の見出し・段落として読み上げられる
 * - 星の色・光の色・行数・列数は props で変えられる。prefers-reduced-motion では光る切り替えを即時にする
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

/** total 個の星から n 個を重複なしで選ぶ */
export function pickStars(
  total: number,
  n: number,
  rand: () => number = Math.random,
): number[] {
  const pool = Array.from({ length: Math.max(0, total) }, (_, i) => i);
  const out: number[] = [];
  for (let k = 0; k < Math.min(n, pool.length); k++) {
    const j = k + Math.floor(rand() * (pool.length - k));
    [pool[k], pool[j]] = [pool[j], pool[k]];
    out.push(pool[k]);
  }
  return out.sort((a, b) => a - b);
}

/** 全部光らせるときの星ごとの遅れ（秒）。列が右へ行くほど遅い */
export const starDelay = (index: number, cols: number, step = 0.01) =>
  +((index % Math.max(1, cols)) * step).toFixed(3);

export interface GlowingStarsProps {
  className?: string;
  style?: CSSProperties;
  rows?: number;
  cols?: number;
  /** 全部光らせる */
  active?: boolean;
  /** 待機中に光らせる数 */
  idleCount?: number;
  /** 待機中に光る星を入れ替える間隔（ms） */
  interval?: number;
  starColor?: string;
  glowColor?: string;
}

export function GlowingStars({
  className,
  style,
  rows = 6,
  cols = 18,
  active = false,
  idleCount = 5,
  interval = 3000,
  starColor = "rgb(102 102 102)",
  glowColor = "rgb(59 130 246)",
}: GlowingStarsProps) {
  const reduced = useReducedMotion();
  const total = rows * cols;
  const [idle, setIdle] = useState<number[]>([]);

  useEffect(() => {
    if (active || reduced || idleCount <= 0 || typeof window === "undefined")
      return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const tick = () => setIdle(pickStars(total, idleCount));
    const start = () => {
      if (timer === undefined && !document.hidden) {
        tick();
        timer = setInterval(tick, interval);
      }
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, reduced, idleCount, interval, total]);

  const lit = new Set(active ? [] : idle);
  return (
    <div
      aria-hidden
      data-motion={reduced ? "reduce" : "full"}
      data-active={active ? "true" : "false"}
      className={cx("pointer-events-none grid gap-px p-1", className)}
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        ...style,
      }}
    >
      {Array.from({ length: total }, (_, i) => {
        const on = active || lit.has(i);
        const delay = active && !reduced ? `${starDelay(i, cols)}s` : "0s";
        const duration = reduced ? "0s" : on ? "0.4s" : "1s";
        return (
          <div
            key={i}
            data-star={on ? "on" : "off"}
            className="relative flex h-4 items-center justify-center"
          >
            <span
              className="relative z-10 h-px w-px rounded-full"
              style={{
                background: on ? "#fff" : starColor,
                transform: on ? "scale(1.4)" : "scale(1)",
                transitionProperty: "transform, background-color",
                transitionDuration: duration,
                transitionDelay: delay,
              }}
            />
            <span
              className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full blur-[1px]"
              style={{
                background: glowColor,
                boxShadow: `0 0 6px 2px ${glowColor}`,
                opacity: on ? 1 : 0,
                transitionProperty: "opacity",
                transitionDuration: duration,
                transitionDelay: delay,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

export interface GlowingStarsCardProps {
  children: ReactNode;
  className?: string;
  rows?: number;
  cols?: number;
  starColor?: string;
  glowColor?: string;
}

/** 星の格子を上に置き、下に見出しと説明を並べるカード */
export function GlowingStarsCard({
  children,
  className,
  rows,
  cols,
  starColor,
  glowColor,
}: GlowingStarsCardProps) {
  const [hover, setHover] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocusWithin(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setFocusWithin(false);
      }}
      className={cx(
        "flex h-full max-h-80 w-full max-w-md flex-col rounded-xl border border-slate-700 bg-[linear-gradient(110deg,#333_0.6%,#222)] p-4",
        className,
      )}
    >
      <div className="flex items-center justify-center">
        <GlowingStars
          active={hover || focusWithin}
          rows={rows}
          cols={cols}
          starColor={starColor}
          glowColor={glowColor}
          className="w-full"
        />
      </div>
      <div className="px-2 pb-2 pt-4">{children}</div>
    </div>
  );
}

export function GlowingStarsTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h3 className={cx("text-xl font-bold text-white", className)}>
      {children}
    </h3>
  );
}

export function GlowingStarsDescription({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={cx("mt-1 text-sm text-slate-300", className)}>{children}</p>
  );
}
