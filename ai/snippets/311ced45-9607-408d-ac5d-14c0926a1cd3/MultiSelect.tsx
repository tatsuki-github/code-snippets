/**
 * MultiSelect — 絞り込み・すべて選択つきの複数選択ドロップダウン
 *
 * 設計参考: Material UI Select(multiple), Vuetify v-select(multiple, chips), shadcn/ui の Faceted Filter
 * - ボタンで開き、検索欄で絞り込み、チェックで選択。選択数は「n 件選択」と先頭のラベルで要約する
 * - 「すべて選択」は絞り込み後に表示されている項目だけを対象にする（隠れた項目を勝手に選ばない）
 * - ↑↓ で移動、Space / Enter で選択の切り替え、Esc で閉じてボタンへフォーカスを戻す。外側クリックでも閉じる
 */

import { KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";

export interface MultiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  value: string[];
  onChange: (value: string[]) => void;
  label?: string;
  placeholder?: string;
  searchable?: boolean;
  /** 選択の上限。超える選択はできない */
  max?: number;
  className?: string;
}

/** 表示中の項目について「すべて選択」を切り替えた結果を返す（無効な項目・上限を考慮） */
export function toggleAllVisible(value: string[], visible: MultiSelectOption[], max?: number): string[] {
  const selectable = visible.filter((o) => !o.disabled).map((o) => o.value);
  const allOn = selectable.length > 0 && selectable.every((v) => value.includes(v));
  if (allOn) return value.filter((v) => !selectable.includes(v));
  const next = [...value];
  for (const v of selectable) {
    if (next.includes(v)) continue;
    if (max !== undefined && next.length >= max) break;
    next.push(v);
  }
  return next;
}

export function summarize(value: string[], options: MultiSelectOption[], placeholder: string): string {
  if (value.length === 0) return placeholder;
  const labels = options.filter((o) => value.includes(o.value)).map((o) => o.label);
  return labels.length <= 2 ? labels.join("、") : `${labels.slice(0, 2).join("、")} ほか ${labels.length - 2} 件`;
}

export function MultiSelect({ options, value, onChange, label, placeholder = "選択してください", searchable = true, max, className = "" }: MultiSelectProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    (searchRef.current ?? listRef.current)?.focus();
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => setActive(0), [query]);

  const full = max !== undefined && value.length >= max;
  const toggle = (o: MultiSelectOption) => {
    if (o.disabled) return;
    if (value.includes(o.value)) onChange(value.filter((v) => v !== o.value));
    else if (!full) onChange([...value, o.value]);
  };

  const close = () => {
    setOpen(false);
    setQuery("");
    buttonRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, visible.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if ((e.key === "Enter" || (e.key === " " && e.target === listRef.current)) && visible[active]) {
      e.preventDefault();
      toggle(visible[active]!);
    }
  };

  const listId = `${id}-list`;
  const selectable = visible.filter((o) => !o.disabled);
  const allOn = selectable.length > 0 && selectable.every((o) => value.includes(o.value));

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {label && (
        <span id={`${id}-label`} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </span>
      )}
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={label ? `${id}-label ${id}-value` : undefined}
        onClick={() => (open ? close() : setOpen(true))}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <span id={`${id}-value`} className={`truncate ${value.length ? "text-slate-900" : "text-slate-400"}`}>
          {summarize(value, options, placeholder)}
        </span>
        <span aria-hidden className="text-slate-400">▾</span>
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-md border border-slate-200 bg-white p-1 shadow-lg" onKeyDown={onKeyDown}>
          {searchable && (
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="絞り込み"
              aria-label="選択肢を絞り込む"
              aria-controls={listId}
              aria-activedescendant={visible[active] ? `${id}-opt-${active}` : undefined}
              className="mb-1 w-full rounded border border-slate-200 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            />
          )}
          <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-500">
            <button type="button" onClick={() => onChange(toggleAllVisible(value, visible, max))} disabled={selectable.length === 0} className="text-blue-600 hover:underline disabled:text-slate-300">
              {allOn ? "表示中の選択を解除" : "表示中をすべて選択"}
            </button>
            {value.length > 0 && (
              <button type="button" onClick={() => onChange([])} className="hover:underline">
                クリア
              </button>
            )}
          </div>
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            aria-label={label ?? placeholder}
            tabIndex={searchable ? -1 : 0}
            aria-activedescendant={!searchable && visible[active] ? `${id}-opt-${active}` : undefined}
            className="max-h-60 overflow-auto focus:outline-none"
          >
            {visible.length === 0 && <li className="px-2 py-2 text-sm text-slate-400">該当なし</li>}
            {visible.map((o, i) => {
              const selected = value.includes(o.value);
              const disabled = o.disabled || (!selected && full);
              return (
                <li
                  key={o.value}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={disabled || undefined}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => !disabled && toggle(o)}
                  className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm ${i === active ? "bg-slate-100" : ""} ${disabled ? "cursor-not-allowed text-slate-300" : "text-slate-800"}`}
                >
                  <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] ${selected ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300"}`}>
                    {selected ? "✓" : ""}
                  </span>
                  {o.label}
                </li>
              );
            })}
          </ul>
          {max !== undefined && <p className="px-2 pt-1 text-right text-xs text-slate-400">{value.length}/{max}</p>}
        </div>
      )}
    </div>
  );
}
