/**
 * Overlay — 画面全体（fixed）や親要素（absolute）を覆う半透明の幕。ぼかし・色・グラデーション・クリックで閉じるに対応
 *
 * 設計参考: Material UI Backdrop, Mantine Overlay
 * - 既定は親要素を覆う（親に position: relative が必要）。fixed で画面全体を覆う
 * - color と opacity から rgba を作る。blur で背景をぼかす（backdrop-filter）。gradient で色の代わりに
 * - onClose は幕そのものを押したときだけ呼ぶ（中身の上の操作では閉じない）
 * - lockScroll（fixed のとき）で body のスクロールを止め、閉じたら戻す。入れ子でも最後の 1 枚が閉じるまで止めたまま
 * - open で表示・非表示をフェードで切り替える（prefers-reduced-motion では即座に）。装飾の幕は aria-hidden
 */

import {
  CSSProperties,
  MouseEvent,
  ReactNode,
  useEffect,
  useState,
} from "react";

/** #rgb / #rrggbb と不透明度から rgba() を作る（それ以外の色は color-mix で混ぜる） */
export function overlayColor(color: string, opacity: number): string {
  const a = Math.min(1, Math.max(0, opacity));
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m)
    return `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;
  const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  const n = parseInt(hex, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

let locks = 0;
let saved: { overflow: string; paddingRight: string } | null = null;

/** body のスクロールを止める（戻す関数を返す。何枚重なっても最後の解除で元に戻る） */
export function lockBodyScroll(): () => void {
  if (typeof document === "undefined") return () => {};
  const body = document.body;
  if (locks === 0) {
    saved = {
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    };
    const width = document.documentElement.clientWidth;
    const scrollbar = width > 0 ? window.innerWidth - width : 0;
    body.style.overflow = "hidden";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  }
  locks++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    if (locks === 0 && saved) {
      body.style.overflow = saved.overflow;
      body.style.paddingRight = saved.paddingRight;
      saved = null;
    }
  };
}

export interface OverlayProps {
  open?: boolean;
  fixed?: boolean;
  color?: string;
  opacity?: number;
  /** ぼかし（px） */
  blur?: number;
  gradient?: string;
  zIndex?: number;
  radius?: number | string;
  lockScroll?: boolean;
  /** 中身を中央に置く */
  center?: boolean;
  duration?: number;
  onClose?: () => void;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function Overlay({
  open = true,
  fixed = false,
  color = "#000",
  opacity = 0.6,
  blur = 0,
  gradient,
  zIndex = 40,
  radius,
  lockScroll = fixed,
  center = false,
  duration = 200,
  onClose,
  children,
  className = "",
  style,
}: OverlayProps) {
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (open) {
      setRendered(true);
      if (reduce) {
        setVisible(true);
        return;
      }
      const raf =
        typeof requestAnimationFrame === "function"
          ? requestAnimationFrame(() => setVisible(true))
          : 0;
      if (!raf) setVisible(true);
      return () => {
        if (raf) cancelAnimationFrame(raf);
      };
    }
    setVisible(false);
    if (reduce) {
      setRendered(false);
      return;
    }
    const t = setTimeout(() => setRendered(false), duration);
    return () => clearTimeout(t);
  }, [open, duration]);

  useEffect(() => {
    if (!open || !fixed || !lockScroll) return;
    return lockBodyScroll();
  }, [open, fixed, lockScroll]);

  if (!rendered) return null;
  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose?.();
  };
  return (
    <div
      data-overlay=""
      data-state={open ? "open" : "closed"}
      aria-hidden={children ? undefined : true}
      onClick={onClose ? handleClick : undefined}
      className={`${fixed ? "fixed" : "absolute"} inset-0 transition-opacity motion-reduce:transition-none ${center ? "flex items-center justify-center" : ""} ${className}`}
      style={{
        zIndex,
        borderRadius: radius,
        background: gradient ?? overlayColor(color, opacity),
        backdropFilter: blur ? `blur(${blur}px)` : undefined,
        WebkitBackdropFilter: blur ? `blur(${blur}px)` : undefined,
        opacity: visible ? 1 : 0,
        transitionDuration: `${duration}ms`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
