/**
 * AnimatedThemeToggler — 押した位置から円が広がるように配色が切り替わる、ライト / ダークの切り替えボタン
 *
 * 設計参考: Magic UI Animated Theme Toggler
 * - View Transitions API（document.startViewTransition）があれば、押した位置から画面の一番遠い角まで円形に新しい配色を広げる
 * - API が無い・prefers-reduced-motion のときは即時に切り替える
 * - <html> の dark クラスと color-scheme を切り替え、localStorage（既定キー "color-scheme"）に "light" / "dark" を保存する
 * - 本物の <button>。aria-pressed でダークかどうかを伝え、名前は「ダークモード」で固定する
 * - SSR ではライトとして描画し、マウント後に <html> の状態・保存値へ合わせる
 */

import { ButtonHTMLAttributes, MouseEvent, useEffect, useState } from "react";
import { flushSync } from "react-dom";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type ThemeMode = "light" | "dark";

/** 点 (x, y) から画面（w × h）の一番遠い角までの距離 = 円が画面を覆い切る半径 */
export function revealRadius(
  x: number,
  y: number,
  w: number,
  h: number,
): number {
  return Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
}

/** 保存値を読む。無い・壊れている・読めないときは null */
export function readStoredTheme(
  storage: Pick<Storage, "getItem"> | null | undefined,
  key: string,
): ThemeMode | null {
  try {
    const v = storage?.getItem(key);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

export function applyTheme(
  mode: ThemeMode,
  root: HTMLElement = document.documentElement,
) {
  root.classList.toggle("dark", mode === "dark");
  root.style.colorScheme = mode;
}

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => { ready: Promise<void> };
};

export interface AnimatedThemeTogglerProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onChange"
> {
  storageKey?: string;
  /** 円が広がる時間（ミリ秒） */
  duration?: number;
  onChange?: (mode: ThemeMode) => void;
}

const Sun = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const Moon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
);

export function AnimatedThemeToggler({
  storageKey = "color-scheme",
  duration = 500,
  onChange,
  type = "button",
  className,
  onClick,
  ...rest
}: AnimatedThemeTogglerProps) {
  const [mode, setMode] = useState<ThemeMode>("light");

  useEffect(() => {
    const root = document.documentElement;
    let store: Storage | null = null;
    try {
      store = window.localStorage;
    } catch {
      store = null;
    }
    const saved = readStoredTheme(store, storageKey);
    const initial: ThemeMode =
      saved ?? (root.classList.contains("dark") ? "dark" : "light");
    setMode(initial);
    if (saved) applyTheme(saved, root);
  }, [storageKey]);

  const commit = (next: ThemeMode) => {
    setMode(next);
    applyTheme(next);
    try {
      window.localStorage.setItem(storageKey, next);
    } catch {
      /* 保存できない環境でも画面上は切り替える */
    }
    onChange?.(next);
  };

  const toggle = (e: MouseEvent<HTMLButtonElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    const next: ThemeMode = mode === "dark" ? "light" : "dark";
    const doc = document as ViewTransitionDoc;
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (typeof doc.startViewTransition !== "function" || reduced) {
      commit(next);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    // キーボードで押したとき（座標 0）はボタンの中心から広げる
    const x = e.clientX || r.left + r.width / 2;
    const y = e.clientY || r.top + r.height / 2;
    const radius = revealRadius(x, y, window.innerWidth, window.innerHeight);
    const transition = doc.startViewTransition(() => {
      flushSync(() => commit(next));
    });
    transition.ready
      .then(() => {
        doc.documentElement.animate?.(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${radius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration,
            easing: "ease-in-out",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {
        /* 遷移が中断されても配色は切り替わっている */
      });
  };

  const dark = mode === "dark";
  return (
    <button
      type={type}
      aria-pressed={dark}
      aria-label="ダークモード"
      title={dark ? "ライトモードに切り替え" : "ダークモードに切り替え"}
      onClick={toggle}
      className={cx(
        "inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700",
        className,
      )}
      {...rest}
    >
      {dark ? <Moon /> : <Sun />}
    </button>
  );
}
