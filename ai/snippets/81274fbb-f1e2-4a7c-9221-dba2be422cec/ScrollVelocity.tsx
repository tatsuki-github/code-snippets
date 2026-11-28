/**
 * ScrollVelocity — スクロールの速さで流れる速度が上がり、スクロールの向きで流れる向きも変わる横帯テキスト
 *
 * 設計参考: Magic UI Scroll Based Velocity
 * - 各行は同じ文を repeat 回並べた帯で、1 つ分の幅ごとに位置を巻き戻して（wrap）継ぎ目なく流す
 * - スクロール量 ÷ 経過時間から速度を求めて平滑化・減衰させ、倍率（velocityMultiplier）と向きを決める。window と中のスクロール要素の両方に反応する（capture で受ける）
 * - 位置の更新は requestAnimationFrame 1 本で style.transform を直接書き換え（再描画しない）、破棄時に rAF とリスナーを解除する
 * - 帯は aria-hidden、各行の文を sr-only で 1 回ずつ読ませる。奇数行は逆向きに流す
 * - prefers-reduced-motion では流さずに静止した帯を表示する
 */

import { ElementType, useEffect, useRef, useState } from "react";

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

/** v を [min, max) の範囲に巻き戻す */
export function wrap(min: number, max: number, v: number): number {
  const range = max - min;
  if (range <= 0) return min;
  return ((((v - min) % range) + range) % range) + min;
}

/** スクロール速度（px/秒）から流れる速さの倍率（1〜1+max） */
export function velocityMultiplier(
  velocity: number,
  sensitivity = 400,
  max = 5,
): number {
  return 1 + Math.min(max, Math.abs(velocity) / Math.max(1, sensitivity));
}

/** スクロールの向き（下へ = 1、上へ = -1、ほぼ止まっていれば前の向き） */
export function scrollDirection(
  velocity: number,
  previous: 1 | -1,
  threshold = 5,
): 1 | -1 {
  if (velocity > threshold) return 1;
  if (velocity < -threshold) return -1;
  return previous;
}

export interface ScrollVelocityProps {
  /** 1 行、または複数行（行ごとに逆向き） */
  children: string | string[];
  /** 基本の速さ（px/秒） */
  baseVelocity?: number;
  /** 1 行に並べる回数 */
  repeat?: number;
  as?: ElementType;
  className?: string;
  rowClassName?: string;
}

export function ScrollVelocity({
  children,
  baseVelocity = 60,
  repeat = 4,
  as: Tag = "div",
  className,
  rowClassName = "text-4xl font-black tracking-tight text-slate-900",
}: ScrollVelocityProps) {
  const rows = Array.isArray(children) ? children : [children];
  const reduced = useReducedMotion();
  const trackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const unitRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const rowCount = rows.length;

  useEffect(() => {
    if (reduced || typeof window.requestAnimationFrame !== "function") return;
    const xs = new Array(rowCount).fill(0) as number[];
    let velocity = 0;
    let dir: 1 | -1 = 1;
    let lastTarget: EventTarget | null = null;
    let lastPos = 0;
    let lastTime = 0;
    const onScroll = (e: Event) => {
      const t = e.target;
      const pos = t instanceof Element ? t.scrollTop : window.scrollY;
      const now = performance.now();
      if (t === lastTarget && lastTime) {
        const dt = Math.max(1, now - lastTime);
        const v = ((pos - lastPos) / dt) * 1000;
        velocity += (v - velocity) * 0.3;
      }
      lastTarget = t;
      lastPos = pos;
      lastTime = now;
    };
    let raf = 0;
    let prev = 0;
    const tick = (now: number) => {
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0;
      prev = now;
      velocity *= 0.92;
      dir = scrollDirection(velocity, dir);
      const mult = velocityMultiplier(velocity);
      for (let i = 0; i < rowCount; i++) {
        const track = trackRefs.current[i];
        const unit = unitRefs.current[i];
        const w = unit ? unit.offsetWidth : 0;
        if (!track || w <= 0) continue;
        const sign = i % 2 === 0 ? -1 : 1;
        xs[i] = wrap(-w, 0, xs[i] + sign * dir * baseVelocity * mult * dt);
        track.style.transform = `translate3d(${xs[i].toFixed(2)}px, 0, 0)`;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [reduced, rowCount, baseVelocity]);

  return (
    <Tag className={cx("relative w-full overflow-hidden", className)}>
      {rows.map((text, i) => (
        <div key={i} className="overflow-hidden whitespace-nowrap py-1">
          <span className="sr-only">{text}</span>
          <div
            aria-hidden="true"
            ref={(el) => {
              trackRefs.current[i] = el;
            }}
            className="flex w-max will-change-transform"
          >
            {Array.from({ length: Math.max(2, repeat) }, (_, k) => (
              <span
                key={k}
                ref={
                  k === 0
                    ? (el) => {
                        unitRefs.current[i] = el;
                      }
                    : undefined
                }
                className={cx("shrink-0 pr-[0.6em]", rowClassName)}
              >
                {text}
              </span>
            ))}
          </div>
        </div>
      ))}
    </Tag>
  );
}
