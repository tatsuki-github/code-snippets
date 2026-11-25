/**
 * BottomSheet — 画面下からせり上がり、つまみを下へドラッグして閉じられるシート（スマホ向けの選択・詳細表示）
 *
 * 設計参考: shadcn/ui Drawer（Vaul）, Material UI SwipeableDrawer, iOS のシート
 * - つまみ（ハンドル）か見出しを下へドラッグし、高さの 30% 以上か素早いフリックで閉じる。足りなければ元に戻る
 * - 中身のスクロールとドラッグがぶつからないよう、ドラッグはハンドルと見出しの領域だけで受ける
 * - 背景クリック・Esc で閉じる。開いている間は背面のスクロールを止め、Tab をシート内に閉じ込める
 * - 閉じたら開く前にフォーカスしていた要素へ戻す。prefers-reduced-motion ではアニメーションしない
 * - 高さは中身に合わせ、最大 maxHeight（既定 85vh）。iPhone の下端（safe-area）にも余白を取る
 */

import { PointerEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  maxHeight?: string;
}

/** ドラッグ量と速度（px/ms）から閉じるかを決める */
export function shouldDismiss(dragY: number, height: number, velocity: number): boolean {
  return dragY > height * 0.3 || (dragY > 24 && velocity > 0.5);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function BottomSheet({ open, onClose, title, children, footer, maxHeight = "85vh" }: BottomSheetProps) {
  const id = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const drag = useRef<{ startY: number; lastY: number; lastT: number; v: number } | null>(null);
  const [dragY, setDragY] = useState(0);
  const [shown, setShown] = useState(false); // 入場アニメーション用

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => setShown(true));
    const first = sheetRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? sheetRef.current)?.focus();
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      setShown(false);
      setDragY(0);
      restoreRef.current?.focus?.();
    };
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !sheetRef.current) return;
    const items = Array.from(sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return e.preventDefault();
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function onPointerDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest("button, a, input")) return;
    drag.current = { startY: e.clientY, lastY: e.clientY, lastT: performance.now(), v: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    d.v = (e.clientY - d.lastY) / Math.max(1, now - d.lastT);
    d.lastY = e.clientY;
    d.lastT = now;
    setDragY(Math.max(0, e.clientY - d.startY));
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const h = sheetRef.current?.offsetHeight ?? 1;
    if (shouldDismiss(dragY, h, d.v)) onClose();
    else setDragY(0);
  }

  if (!open || typeof document === "undefined") return null;
  const dragging = drag.current !== null;
  return createPortal(
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div aria-hidden onClick={onClose} className={["absolute inset-0 bg-slate-900/40 transition-opacity motion-reduce:transition-none", shown ? "opacity-100" : "opacity-0"].join(" ")} />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        style={{ maxHeight, transform: shown ? `translateY(${dragY}px)` : "translateY(100%)" }}
        className={[
          "absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-lg flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none",
          dragging ? "" : "transition-transform duration-300 ease-out motion-reduce:transition-none",
        ].join(" ")}
      >
        <div onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} className="cursor-grab touch-none select-none px-4 pb-2 pt-3 active:cursor-grabbing">
          <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300" />
          <div className="flex items-center justify-between gap-2">
            <h2 id={`${id}-title`} className="text-base font-semibold text-slate-900">
              {title}
            </h2>
            <button type="button" onClick={onClose} aria-label="閉じる" className="rounded p-1 text-slate-500 hover:bg-slate-100">
              ✕
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && <div className="border-t border-slate-200 px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
