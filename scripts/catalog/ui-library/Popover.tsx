/**
 * Popover — トリガー隣に表示するフローティングパネル
 *
 * 設計参考: shadcn/ui Popover, Material UI Popover
 * - 4 方向 + start/end 揃え、画面端でフリップ
 * - 外側クリック・Esc で閉じる。制御（open/onOpenChange）・非制御の両対応
 */

import { ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Side = "top" | "bottom";
type Align = "start" | "center" | "end";

interface PopoverProps {
  trigger: (props: { onClick: () => void; "aria-expanded": boolean; "aria-controls": string; "aria-haspopup": "dialog" }) => ReactNode;
  children: ReactNode;
  side?: Side;
  align?: Align;
  offset?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

export function Popover({ trigger, children, side = "bottom", align = "start", offset = 8, open, onOpenChange, className = "w-64" }: PopoverProps) {
  const id = useId();
  const [innerOpen, setInnerOpen] = useState(false);
  const isOpen = open ?? innerOpen;
  const setOpen = useCallback(
    (v: boolean) => {
      if (open === undefined) setInnerOpen(v);
      onOpenChange?.(v);
    },
    [open, onOpenChange]
  );
  const anchorRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [layoutTick, setLayoutTick] = useState(0);

  useLayoutEffect(() => {
    if (!isOpen || !anchorRef.current || !panelRef.current) return;
    const a = anchorRef.current.getBoundingClientRect();
    const p = panelRef.current.getBoundingClientRect();
    let useSide: Side = side;
    if (side === "bottom" && a.bottom + offset + p.height > window.innerHeight && a.top - offset - p.height > 0) useSide = "top";
    if (side === "top" && a.top - offset - p.height < 0) useSide = "bottom";
    const top = useSide === "bottom" ? a.bottom + offset : a.top - offset - p.height;
    let left = align === "start" ? a.left : align === "end" ? a.right - p.width : a.left + a.width / 2 - p.width / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - p.width - 8));
    setPos({ top: top + window.scrollY, left: left + window.scrollX });
  }, [isOpen, side, align, offset, layoutTick]);

  useEffect(() => {
    if (!isOpen) {
      setPos(null);
      return;
    }
    // ウィンドウサイズが変わったら位置を計算し直す
    const onResize = () => setLayoutTick((t) => t + 1);
    window.addEventListener("resize", onResize);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !anchorRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onResize);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen, setOpen]);

  return (
    <>
      <span ref={anchorRef} className="inline-block">
        {trigger({ onClick: () => setOpen(!isOpen), "aria-expanded": isOpen, "aria-controls": id, "aria-haspopup": "dialog" })}
      </span>
      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panelRef}
            id={id}
            role="dialog"
            style={{ position: "absolute", top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
            className={["z-50 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-lg", className].join(" ")}
          >
            {children}
          </div>,
          document.body
        )}
    </>
  );
}
