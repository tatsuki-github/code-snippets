/**
 * ContextMenu — 右クリック（長押し）で開くコンテキストメニュー
 *
 * 設計参考: shadcn/ui ContextMenu, Material UI Menu(anchorPosition)
 * - カーソル位置に表示し、画面端ではみ出さないよう補正。↑↓・Enter・Esc に対応
 * - 触覚デバイス向けに 500ms 長押しでも開く
 */

import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface ContextMenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface ContextMenuProps {
  items: ContextMenuItem[];
  children: ReactNode;
  className?: string;
}

export function ContextMenu({ items, children, className = "" }: ContextMenuProps) {
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useLayoutEffect(() => {
    if (!point || !menuRef.current) return setPos(null);
    const r = menuRef.current.getBoundingClientRect();
    setPos({ x: Math.min(point.x, window.innerWidth - r.width - 8), y: Math.min(point.y, window.innerHeight - r.height - 8) });
  }, [point]);

  useEffect(() => {
    if (!point) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
    const close = () => setPoint(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", close);
    document.addEventListener("scroll", close, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("scroll", close, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [point]);

  function onMenuKey(e: React.KeyboardEvent) {
    const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []);
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") buttons[(i + 1) % buttons.length]?.focus();
    else if (e.key === "ArrowUp") buttons[(i - 1 + buttons.length) % buttons.length]?.focus();
    else return;
    e.preventDefault();
  }

  return (
    <div
      className={className}
      onContextMenu={(e) => {
        e.preventDefault();
        setPoint({ x: e.clientX, y: e.clientY });
      }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        press.current = setTimeout(() => setPoint({ x: t.clientX, y: t.clientY }), 500);
      }}
      onTouchEnd={() => clearTimeout(press.current)}
      onTouchMove={() => clearTimeout(press.current)}
    >
      {children}
      {point &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={onMenuKey}
            style={{ position: "fixed", left: pos?.x ?? point.x, top: pos?.y ?? point.y, visibility: pos ? "visible" : "hidden" }}
            className="z-[85] min-w-[10rem] rounded-md border border-slate-200 bg-white py-1 shadow-lg"
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  item.onSelect();
                  setPoint(null);
                }}
                className={["block w-full px-3 py-2 text-left text-sm focus:outline-none disabled:opacity-40", item.danger ? "text-red-600 focus:bg-red-50" : "text-slate-700 focus:bg-slate-100"].join(" ")}
              >
                {item.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
