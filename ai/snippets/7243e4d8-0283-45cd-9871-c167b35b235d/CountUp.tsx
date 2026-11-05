/**
 * CountUp — 数値が変化したときにアニメーションで追従するカウンター
 *
 * 設計参考: Vuetify の v-counter 風表示、ダッシュボード用アニメーション数値
 * - requestAnimationFrame の ease-out。prefers-reduced-motion では即時に値を切り替える
 * - format で桁区切り・通貨などを指定
 */

import { useEffect, useRef, useState } from "react";

interface CountUpProps {
  value: number;
  duration?: number;
  format?: (n: number) => string;
  className?: string;
}

export function CountUp({ value, duration = 800, format = (n) => Math.round(n).toLocaleString(), className = "" }: CountUpProps) {
  const [display, setDisplay] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || duration <= 0) {
      setDisplay(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = origin + (value - origin) * eased;
      from.current = current;
      setDisplay(current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return <span className={["tabular-nums", className].join(" ")} aria-label={format(value)}>{format(display)}</span>;
}
