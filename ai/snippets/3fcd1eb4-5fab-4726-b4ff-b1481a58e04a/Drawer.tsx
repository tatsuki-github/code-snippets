/**
 * Drawer — 四方向から開くサイドパネル（Sheet 相当）
 *
 * 設計参考: shadcn/ui Sheet, Material UI Drawer, Vuetify v-navigation-drawer
 * - ポータル描画、Esc・背景クリックで閉じる、フォーカストラップ、背面スクロール固定
 * - 開閉時に呼び出し元へフォーカスを戻す
 */

import { ReactNode, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

type Side = "left" | "right" | "top" | "bottom";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  side?: Side;
  children: ReactNode;
  footer?: ReactNode;
  widthClass?: string;
}

const position: Record<Side, { panel: string; hidden: string }> = {
  right: { panel: "right-0 top-0 h-full", hidden: "translate-x-full" },
  left: { panel: "left-0 top-0 h-full", hidden: "-translate-x-full" },
  top: { panel: "left-0 top-0 w-full max-h-[85dvh]", hidden: "-translate-y-full" },
  bottom: { panel: "bottom-0 left-0 w-full max-h-[85dvh]", hidden: "translate-y-full" },
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Drawer({ open, onClose, title, side = "right", children, footer, widthClass = "w-[22rem] max-w-[90vw]" }: DrawerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  // onClose が毎レンダー新しい関数でも、効果を再実行（フォーカス奪取）しないよう ref で保持する
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      if (e.key !== "Tab" || !panelRef.current) return;
      const nodes = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      returnFocus.current?.focus();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  const isHorizontal = side === "left" || side === "right";

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={[
          "absolute flex flex-col bg-white shadow-2xl outline-none",
          position[side].panel,
          isHorizontal ? widthClass : "",
        ].join(" ")}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          {title ? (
            <h2 id={titleId} className="text-base font-semibold text-slate-900">
              {title}
            </h2>
          ) : (
            <span />
          )}
          <button type="button" aria-label="閉じる" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm text-slate-700">{children}</div>
        {footer && <div className="shrink-0 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
