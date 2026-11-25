/**
 * Tooltip — 要素にホバー・フォーカスしたときに短い説明を出すツールチップ（子要素 1 つを包む）
 *
 * 設計参考: shadcn/ui Tooltip, Material UI Tooltip, WAI-ARIA APG Tooltip
 * - 子要素に aria-describedby と各イベントを付け足す（子の既存ハンドラーも呼ぶ）
 * - 開くまで delay ms 待ち、閉じるのは少し猶予を置く。ツールチップ自体にマウスを移しても消えない（WCAG 1.4.13）
 * - Esc で閉じる。上下左右に出し、画面からはみ出す側は反対へフリップ、左右は画面内に収める
 * - アイコンだけのボタンの「名前」には使わない（読み上げ名は aria-label で付ける。これは補足説明用）
 * - 多数の要素に付けるなら、属性ベースの AppTooltipProvider（1 つの購読で済む）も検討する
 */

import { cloneElement, isValidElement, ReactElement, ReactNode, SyntheticEvent, useEffect, useId, useLayoutEffect, useRef, useState, version } from "react";
import { createPortal } from "react-dom";

type Side = "top" | "bottom" | "left" | "right";

interface TooltipProps {
  content: ReactNode;
  children: ReactElement<Record<string, unknown>>;
  side?: Side;
  delay?: number;
  closeDelay?: number;
  disabled?: boolean;
}

/** 置き場所を決める（はみ出すなら反対側へ）。rect はビューポート基準 */
export function placeTooltip(anchor: { top: number; left: number; width: number; height: number }, tip: { width: number; height: number }, side: Side, viewport: { width: number; height: number }, gap = 8) {
  const opposite: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };
  const fits = (s: Side) =>
    s === "top" ? anchor.top - gap - tip.height >= 0 : s === "bottom" ? anchor.top + anchor.height + gap + tip.height <= viewport.height : s === "left" ? anchor.left - gap - tip.width >= 0 : anchor.left + anchor.width + gap + tip.width <= viewport.width;
  const use = fits(side) || !fits(opposite[side]) ? side : opposite[side];
  let top = 0;
  let left = 0;
  if (use === "top" || use === "bottom") {
    top = use === "top" ? anchor.top - gap - tip.height : anchor.top + anchor.height + gap;
    left = anchor.left + anchor.width / 2 - tip.width / 2;
  } else {
    left = use === "left" ? anchor.left - gap - tip.width : anchor.left + anchor.width + gap;
    top = anchor.top + anchor.height / 2 - tip.height / 2;
  }
  left = Math.max(4, Math.min(left, viewport.width - tip.width - 4));
  top = Math.max(4, Math.min(top, viewport.height - tip.height - 4));
  return { top, left, side: use };
}

export function Tooltip({ content, children, side = "top", delay = 300, closeDelay = 100, disabled = false }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tipRef.current) {
      setPos(null);
      return;
    }
    const a = anchorRef.current.getBoundingClientRect();
    const t = tipRef.current.getBoundingClientRect();
    const p = placeTooltip(a, t, side, { width: window.innerWidth, height: window.innerHeight });
    setPos({ top: p.top, left: p.left });
  }, [open, side, content]);

  const show = (wait: number) => {
    if (disabled) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), wait);
  };
  const hide = (wait: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), wait);
  };

  if (!isValidElement(children)) return children;
  const props = children.props;
  const chain =
    (name: string, fn: () => void) =>
    (e: SyntheticEvent) => {
      (props[name] as ((e: SyntheticEvent) => void) | undefined)?.(e);
      fn();
    };

  // 子が自分の ref を持っていれば、それにも要素を渡す（React 19 は props.ref、18 は element.ref）
  const ownRef = (version.startsWith("18") ? (children as unknown as { ref?: unknown }).ref : props.ref) as ((el: HTMLElement | null) => void) | { current: HTMLElement | null } | null | undefined;
  const child = cloneElement(children, {
    ref: (el: HTMLElement | null) => {
      anchorRef.current = el;
      if (typeof ownRef === "function") ownRef(el);
      else if (ownRef) ownRef.current = el;
    },
    "aria-describedby": [props["aria-describedby"], open ? id : null].filter(Boolean).join(" ") || undefined,
    onMouseEnter: chain("onMouseEnter", () => show(delay)),
    onMouseLeave: chain("onMouseLeave", () => hide(closeDelay)),
    onFocus: chain("onFocus", () => show(0)),
    onBlur: chain("onBlur", () => hide(0)),
    onPointerDown: chain("onPointerDown", () => hide(0)),
  });

  return (
    <>
      {child}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            onMouseEnter={() => clearTimeout(timer.current)}
            onMouseLeave={() => hide(closeDelay)}
            style={{ position: "fixed", top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
            className="z-[60] max-w-xs rounded-md bg-slate-900 px-2.5 py-1.5 text-xs leading-relaxed text-white shadow-lg"
          >
            {content}
          </div>,
          document.body
        )}
    </>
  );
}
