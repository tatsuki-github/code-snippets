/**
 * CommandPalette — Ctrl/⌘+K で開くコマンド検索パレット
 *
 * 設計参考: shadcn/ui Command, Vuetify 風のクイックアクション
 * - グループ・キーワード・ショートカット表示、↑↓ + Enter、Esc で閉じる
 * - ポータル描画。hotkey を指定すると開閉トグルを自動登録
 */

import { ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface Command {
  id: string;
  label: string;
  group?: string;
  keywords?: string[];
  shortcut?: string;
  icon?: ReactNode;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commands: Command[];
  placeholder?: string;
  hotkey?: string;
}

export function CommandPalette({ open, onOpenChange, commands, placeholder = "コマンドを検索…", hotkey = "k" }: CommandPaletteProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === hotkey) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hotkey, open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => [c.label, c.group ?? "", ...(c.keywords ?? [])].some((s) => s.toLowerCase().includes(q)));
  }, [commands, query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function run(c: Command) {
    onOpenChange(false);
    c.onRun();
  }

  if (!open || typeof document === "undefined") return null;

  let lastGroup: string | undefined;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/40 px-4 pt-[15vh]" onMouseDown={() => onOpenChange(false)}>
      <div role="dialog" aria-modal="true" aria-label="コマンドパレット" onMouseDown={(e) => e.stopPropagation()} className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl">
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={results[active] ? `${id}-${results[active].id}` : undefined}
          value={query}
          placeholder={placeholder}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return; // 日本語入力の変換確定の Enter でコマンドを実行しない
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && results[active]) {
              e.preventDefault();
              run(results[active]);
            } else if (e.key === "Escape") onOpenChange(false);
          }}
          className="w-full border-b border-slate-200 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <ul id={`${id}-list`} ref={listRef} role="listbox" className="max-h-72 overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500">該当するコマンドがありません</li>}
          {results.map((c, i) => {
            const header = c.group !== lastGroup ? c.group : undefined;
            lastGroup = c.group;
            return (
              <li key={c.id} role="presentation">
                {header && <div className="px-3 pb-1 pt-2 text-xs font-semibold text-slate-400">{header}</div>}
                <div
                  id={`${id}-${c.id}`}
                  role="option"
                  data-index={i}
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => run(c)}
                  className={["flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm", i === active ? "bg-blue-50 text-blue-700" : "text-slate-700"].join(" ")}
                >
                  {c.icon && <span aria-hidden="true">{c.icon}</span>}
                  <span className="flex-1">{c.label}</span>
                  {c.shortcut && <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 text-xs text-slate-500">{c.shortcut}</kbd>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body
  );
}
