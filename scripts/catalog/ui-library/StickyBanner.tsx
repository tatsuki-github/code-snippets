/**
 * StickyBanner — 上端に貼り付くお知らせ帯。下へスクロールすると隠れ、上へ戻すと現れ、閉じられる
 *
 * 設計参考: Aceternity Sticky Banner
 * - position: sticky で上端に貼り付く。hideOnScroll では下方向のスクロールで上へ逃がす（判定は bannerVisible）
 * - 閉じるボタンは aria-label 付き。閉じたら onDismiss を呼んで描画しない（記憶は呼び出し側で）
 * - role="region" + aria-label で「お知らせ」ランドマークにする。トーンは info / success / warning
 * - スクロールは passive リスナー＋rAF。reduced-motion では隠す・出すをアニメーションしない
 */

import { ReactNode, useEffect, useRef, useState } from "react";

type ScrollRoot = { current: HTMLElement | null };

/** 直前と今のスクロール位置から、帯を出しておくか */
export function bannerVisible(
  prevY: number,
  y: number,
  visible: boolean,
  threshold = 4,
  topOffset = 24,
): boolean {
  if (y <= topOffset) return true;
  if (y > prevY + threshold) return false;
  if (y < prevY - threshold) return true;
  return visible;
}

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

const TONES = {
  info: "bg-gradient-to-r from-indigo-600 to-sky-500 text-white",
  success: "bg-emerald-600 text-white",
  warning: "bg-amber-300 text-amber-950",
} as const;

interface StickyBannerProps {
  children: ReactNode;
  "aria-label"?: string;
  tone?: keyof typeof TONES;
  hideOnScroll?: boolean;
  dismissible?: boolean;
  onDismiss?: () => void;
  scrollContainer?: ScrollRoot;
  className?: string;
}

export function StickyBanner({
  children,
  "aria-label": ariaLabel = "お知らせ",
  tone = "info",
  hideOnScroll = true,
  dismissible = true,
  onDismiss,
  scrollContainer,
  className = "",
}: StickyBannerProps) {
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const prev = useRef(0);

  useEffect(() => {
    if (!hideOnScroll || dismissed) return;
    const el = scrollContainer?.current ?? null;
    const target: HTMLElement | Window = el ?? window;
    let raf = 0;
    const read = () => {
      raf = 0;
      const y = el ? el.scrollTop : window.scrollY;
      setVisible((v) => bannerVisible(prev.current, y, v));
      prev.current = y;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      target.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [hideOnScroll, dismissed, scrollContainer]);

  if (dismissed) return null;
  return (
    <div
      role="region"
      aria-label={ariaLabel}
      data-visible={visible}
      onFocus={() => setVisible(true)}
      className={[
        "sticky top-0 z-40 flex min-h-11 items-center justify-center gap-3 px-10 py-2 text-center text-sm",
        TONES[tone],
        className,
      ].join(" ")}
      style={{
        transform: visible ? "none" : "translateY(-100%)",
        transition: reduced ? undefined : "transform 220ms ease",
      }}
    >
      <div>{children}</div>
      {dismissible && (
        <button
          type="button"
          aria-label={`${ariaLabel}を閉じる`}
          onClick={() => {
            setDismissed(true);
            onDismiss?.();
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 opacity-80 hover:bg-black/10 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      )}
    </div>
  );
}
