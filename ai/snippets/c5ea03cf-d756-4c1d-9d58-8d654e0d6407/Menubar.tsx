/**
 * Menubar — アプリ上部の「ファイル / 編集 / 表示」型メニューバー（role="menubar"）
 *
 * 設計参考: shadcn/ui Menubar, WAI-ARIA APG Menubar
 * - ←→ でメニュー間を移動（開いていれば隣のメニューも開いたまま）、↓ / Enter / Space で開く
 * - メニュー内は ↑↓・Home/End で移動、Enter/Space で実行、Esc で閉じてメニューバーへ復帰
 * - チェック項目（checked）・ショートカット表示・区切り線・無効項目に対応
 * - 外側クリックで閉じる。roving tabindex で Tab はメニューバー全体で 1 回だけ止まる
 */

import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";

export type MenubarEntry =
  | { type: "item"; label: string; onSelect: () => void; shortcut?: string; disabled?: boolean; checked?: boolean }
  | { type: "separator" };

export interface MenubarMenu {
  label: string;
  items: MenubarEntry[];
}

interface MenubarProps {
  menus: MenubarMenu[];
  "aria-label"?: string;
  className?: string;
}

/** 有効な項目の index 一覧 */
export function enabledIndexes(items: MenubarEntry[]): number[] {
  return items.map((e, i) => (e.type === "item" && !e.disabled ? i : -1)).filter((i) => i >= 0);
}

/** 有効な項目の中で delta だけ移動した index（端で循環）。 */
export function stepIndex(items: MenubarEntry[], current: number, delta: number): number {
  const enabled = enabledIndexes(items);
  if (enabled.length === 0) return -1;
  const pos = enabled.indexOf(current);
  if (pos < 0) return delta >= 0 ? enabled[0] : enabled[enabled.length - 1];
  return enabled[(pos + delta + enabled.length) % enabled.length];
}

export function Menubar({ menus, "aria-label": ariaLabel = "メニューバー", className = "" }: MenubarProps) {
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState(0); // roving tabindex の位置
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [focusItem, setFocusItem] = useState<"first" | "last" | null>(null);

  useEffect(() => {
    if (openIndex === null || !focusItem) return;
    const items = menus[openIndex].items;
    const enabled = enabledIndexes(items);
    const target = focusItem === "first" ? enabled[0] : enabled[enabled.length - 1];
    if (target !== undefined) itemRefs.current[target]?.focus();
    setFocusItem(null);
  }, [openIndex, focusItem, menus]);

  useEffect(() => {
    if (openIndex === null) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpenIndex(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [openIndex]);

  function openMenu(i: number, focus: "first" | "last" = "first") {
    setActive(i);
    setOpenIndex(i);
    setFocusItem(focus);
  }

  function close(returnTo = openIndex) {
    setOpenIndex(null);
    if (returnTo !== null) triggerRefs.current[returnTo]?.focus();
  }

  function moveTrigger(delta: number) {
    const next = (active + delta + menus.length) % menus.length;
    setActive(next);
    triggerRefs.current[next]?.focus();
    if (openIndex !== null) openMenu(next);
  }

  function onTriggerKeyDown(e: KeyboardEvent, i: number) {
    if (e.key === "ArrowRight") moveTrigger(1);
    else if (e.key === "ArrowLeft") moveTrigger(-1);
    else if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") openMenu(i, "first");
    else if (e.key === "ArrowUp") openMenu(i, "last");
    else if (e.key === "Home") {
      setActive(0);
      triggerRefs.current[0]?.focus();
    } else if (e.key === "End") {
      setActive(menus.length - 1);
      triggerRefs.current[menus.length - 1]?.focus();
    } else return;
    e.preventDefault();
  }

  function onMenuKeyDown(e: KeyboardEvent, items: MenubarEntry[]) {
    const current = itemRefs.current.findIndex((el) => el === document.activeElement);
    const focusAt = (i: number) => i >= 0 && itemRefs.current[i]?.focus();
    if (e.key === "ArrowDown") focusAt(stepIndex(items, current, 1));
    else if (e.key === "ArrowUp") focusAt(stepIndex(items, current, -1));
    else if (e.key === "Home") focusAt(enabledIndexes(items)[0] ?? -1);
    else if (e.key === "End") focusAt(enabledIndexes(items).slice(-1)[0] ?? -1);
    else if (e.key === "ArrowRight") moveTrigger(1);
    else if (e.key === "ArrowLeft") moveTrigger(-1);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") setOpenIndex(null);
    else return;
    if (e.key !== "Tab") e.preventDefault();
  }

  return (
    <div ref={rootRef} role="menubar" aria-label={ariaLabel} className={["flex items-center gap-0.5 rounded-md border border-slate-200 bg-white p-1", className].join(" ")}>
      {menus.map((menu, i) => {
        const open = openIndex === i;
        const menuId = `${baseId}-m${i}`;
        return (
          <div key={menu.label} className="relative">
            <button
              ref={(el) => {
                triggerRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={open}
              aria-controls={open ? menuId : undefined}
              tabIndex={active === i ? 0 : -1}
              onClick={() => (open ? setOpenIndex(null) : openMenu(i))}
              onMouseEnter={() => openIndex !== null && openIndex !== i && openMenu(i)}
              onKeyDown={(e) => onTriggerKeyDown(e, i)}
              className={["rounded px-3 py-1 text-sm text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500", open ? "bg-slate-100" : ""].join(" ")}
            >
              {menu.label}
            </button>
            {open && (
              <div
                id={menuId}
                role="menu"
                aria-label={menu.label}
                onKeyDown={(e) => onMenuKeyDown(e, menu.items)}
                className="absolute left-0 top-full z-50 mt-1 min-w-52 rounded-md border border-slate-200 bg-white p-1 shadow-lg"
              >
                {menu.items.map((entry, j) =>
                  entry.type === "separator" ? (
                    <div key={`sep-${j}`} role="separator" className="my-1 h-px bg-slate-200" />
                  ) : (
                    <button
                      key={entry.label}
                      ref={(el) => {
                        itemRefs.current[j] = el;
                      }}
                      type="button"
                      role={entry.checked === undefined ? "menuitem" : "menuitemcheckbox"}
                      aria-checked={entry.checked}
                      aria-disabled={entry.disabled || undefined}
                      tabIndex={-1}
                      onClick={() => {
                        if (entry.disabled) return;
                        entry.onSelect();
                        close(i);
                      }}
                      className={[
                        "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm outline-none",
                        entry.disabled ? "cursor-not-allowed text-slate-400" : "text-slate-700 hover:bg-slate-100 focus:bg-slate-100",
                      ].join(" ")}
                    >
                      <span aria-hidden className="w-4 text-center">
                        {entry.checked ? "✓" : ""}
                      </span>
                      <span className="flex-1">{entry.label}</span>
                      {entry.shortcut && <kbd className="font-sans text-xs text-slate-400">{entry.shortcut}</kbd>}
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

