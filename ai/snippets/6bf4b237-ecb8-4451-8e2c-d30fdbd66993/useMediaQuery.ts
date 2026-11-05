/**
 * useMediaQuery — メディアクエリ Hook（レスポンシブ対応）
 *
 * SSR 安全。window.matchMedia を使用。
 */

import { useEffect, useState } from "react";

/**
 * メディアクエリの一致状態を返す
 * @example
 * const isMobile = useMediaQuery("(max-width: 768px)");
 * const isDark = useMediaQuery("(prefers-color-scheme: dark)");
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const mediaQuery = window.matchMedia(query);
    setMatches(mediaQuery.matches);

    function handleChange(e: MediaQueryListEvent) {
      setMatches(e.matches);
    }

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [query]);

  return matches;
}

// ================================================================
// よく使うブレークポイントのプリセット（Tailwind に合わせた定義）
// ================================================================

export const breakpoints = {
  sm:  "(min-width: 640px)",
  md:  "(min-width: 768px)",
  lg:  "(min-width: 1024px)",
  xl:  "(min-width: 1280px)",
  "2xl": "(min-width: 1536px)",
} as const;

type Breakpoint = keyof typeof breakpoints;

/**
 * Tailwind のブレークポイントに対応した Hook
 * @example
 * const isDesktop = useBreakpoint("lg"); // lg 以上で true
 */
export function useBreakpoint(bp: Breakpoint): boolean {
  return useMediaQuery(breakpoints[bp]);
}

// 使用例:
// const isDesktop = useBreakpoint("md");
// const isDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
// const isReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
