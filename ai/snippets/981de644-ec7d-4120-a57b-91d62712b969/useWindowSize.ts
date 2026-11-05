/**
 * useWindowSize — ウィンドウサイズとブレークポイントを返すフック
 *
 * 設計参考: Vuetify の useDisplay, Material UI の useMediaQuery/useTheme().breakpoints
 * - resize は rAF で間引く。SSR では width/height を 0 で返し、マウント後に更新
 * - breakpoint は Tailwind の既定値（sm 640 / md 768 / lg 1024 / xl 1280 / 2xl 1536）に合わせる
 */

import { useEffect, useState } from "react";

export type Breakpoint = "base" | "sm" | "md" | "lg" | "xl" | "2xl";

const POINTS: [Breakpoint, number][] = [["2xl", 1536], ["xl", 1280], ["lg", 1024], ["md", 768], ["sm", 640]];

export function breakpointOf(width: number): Breakpoint {
  return POINTS.find(([, min]) => width >= min)?.[0] ?? "base";
}

export function useWindowSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSize({ width: window.innerWidth, height: window.innerHeight }));
    };
    setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
    };
  }, []);

  const breakpoint = breakpointOf(size.width);
  return { ...size, breakpoint, isMobile: size.width > 0 && size.width < 768 };
}
