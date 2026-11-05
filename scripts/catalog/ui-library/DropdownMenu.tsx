/**
 * DropdownMenu — アクションメニュー（role="menu"）
 *
 * 設計参考: shadcn/ui DropdownMenu, Material UI Menu
 * - ↑↓・Home/End・文字キー先頭一致で移動、Enter/Space で実行、Esc で閉じてトリガーへ復帰
 * - separator / 危険操作（danger）/ 無効項目に対応
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

export type MenuEntry =
  | { type: "item"; label: ReactNode; onSelect: () => void; disabled?: boolean; danger?: boolean; shortcut?: string }
  | { type: "separator" };

interface DropdownMenuProps {
  trigger: ReactNode;
  items: MenuEntry[];
  align?: "start" | "end";
  triggerClassName?: string;
}

export function DropdownMenu({ trigger, items, align = "start", triggerClassName = "" }: DropdownMenuProps) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);
  const enabled = items.map((e, i) => (e.type === "item" && !e.disabled ? i : -1)).filter((i) => i >= 0);

  function focusItem(index: number) {
    itemRefs.current[index]?.focus();
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  useEffect(() => {
    if (open) focusItem(enabled[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function onMenuKeyDown(e: React.KeyboardEvent) {
    const current = itemRefs.current.findIndex((el) => el === document.activeElement);
    const pos = enabled.indexOf(current);
    if (e.key === "ArrowDown") focusItem(enabled[(pos + 1) % enabled.length]);
    else if (e.key === "ArrowUp") focusItem(enabled[(pos - 1 + enabled.length) % enabled.length]);
    else if (e.key === "Home") focusItem(enabled[0]);
    else if (e.key === "End") focusItem(enabled[enabled.length - 1]);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") close(false);
    else if (e.key.length === 1) {
      const next = enabled.find((i) => {
        const entry = items[i];
        return entry.type === "item" && typeof entry.label === "string" && entry.label.toLowerCase().startsWith(e.key.toLowerCase());
      });
      if (next !== undefined) focusItem(next);
      return;
    } else return;
    e.preventDefault();
  }

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={triggerClassName || "inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={id}
          role="menu"
          onKeyDown={onMenuKeyDown}
          className={["absolute z-30 mt-1 min-w-[12rem] rounded-md border border-slate-200 bg-white py-1 shadow-lg", align === "end" ? "right-0" : "left-0"].join(" ")}
        >
          {items.map((entry, i) =>
            entry.type === "separator" ? (
              <div key={i} role="separator" className="my-1 h-px bg-slate-200" />
            ) : (
              <button
                key={i}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role="menuitem"
                disabled={entry.disabled}
                tabIndex={-1}
                onClick={() => {
                  entry.onSelect();
                  close();
                }}
                className={[
                  "flex w-full items-center justify-between gap-6 px-3 py-2 text-left text-sm focus:outline-none",
                  entry.danger ? "text-red-600 focus:bg-red-50" : "text-slate-700 focus:bg-slate-100",
                  "disabled:cursor-not-allowed disabled:opacity-40",
                ].join(" ")}
              >
                <span>{entry.label}</span>
                {entry.shortcut && <span className="text-xs text-slate-400">{entry.shortcut}</span>}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
