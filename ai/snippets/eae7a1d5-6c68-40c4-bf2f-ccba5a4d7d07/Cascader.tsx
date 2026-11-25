/**
 * Cascader — 階層の選択肢を列ごとにたどって選ぶ（都道府県 → 市区町村、大分類 → 中分類 → 小分類）
 *
 * 設計参考: Ant Design Cascader, Element Plus Cascader
 * - 列を左から右へたどる。↑↓ で列内を移動、→ / Enter で子の列へ、← で親の列へ、Esc で閉じる
 * - 末端（子がない項目）を選ぶと確定。changeOnSelect で途中の階層でも確定できる
 * - 検索語を入れると、すべての末端までの経路を「東京都 / 渋谷区」の形で横断検索する
 * - 値は経路（value の配列）で持つ。表示は label を「 / 」でつなぐ
 */

import { KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";

export interface CascaderOption {
  value: string;
  label: string;
  children?: CascaderOption[];
  disabled?: boolean;
}

interface CascaderProps {
  options: CascaderOption[];
  value: string[];
  onChange: (path: string[], labels: string[]) => void;
  label: string;
  placeholder?: string;
  /** 途中の階層でも確定できる */
  changeOnSelect?: boolean;
  searchable?: boolean;
  separator?: string;
}

/** value の経路に対応する option の配列（途中で見つからなければそこまで） */
export function resolvePath(options: CascaderOption[], path: string[]): CascaderOption[] {
  const out: CascaderOption[] = [];
  let level: CascaderOption[] | undefined = options;
  for (const v of path) {
    const hit: CascaderOption | undefined = level?.find((o) => o.value === v);
    if (!hit) break;
    out.push(hit);
    level = hit.children;
  }
  return out;
}

/** 末端までの経路をすべて列挙（無効な項目を含む経路は除く） */
export function flattenPaths(options: CascaderOption[], prefix: CascaderOption[] = []): CascaderOption[][] {
  return options.flatMap((o) => {
    if (o.disabled) return [];
    const path = [...prefix, o];
    return o.children?.length ? flattenPaths(o.children, path) : [path];
  });
}

export function Cascader({ options, value, onChange, label, placeholder = "選択してください", changeOnSelect = false, searchable = true, separator = " / " }: CascaderProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string[]>(value); // 開いている経路
  const [focus, setFocus] = useState({ col: 0, row: 0 });
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const selected = resolvePath(options, value);
  const display = selected.map((o) => o.label).join(separator);
  const activeOpts = resolvePath(options, active);
  const columns = [options, ...activeOpts.map((o) => o.children ?? [])].filter((c) => c.length > 0);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return flattenPaths(options).filter((p) => p.some((o) => o.label.toLowerCase().includes(q)));
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (!open || query) return;
    panelRef.current?.querySelector<HTMLElement>(`[data-cell="${focus.col}-${focus.row}"]`)?.focus();
  }, [open, focus, query]);

  function openPanel() {
    setActive(value);
    setQuery("");
    const resolved = resolvePath(options, value);
    const col = Math.max(0, resolved.length - 1);
    const row = Math.max(0, (col === 0 ? options : (resolved[col - 1]?.children ?? [])).findIndex((o) => o.value === value[col]));
    setFocus({ col, row });
    setOpen(true);
  }

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function commit(path: CascaderOption[]) {
    onChange(
      path.map((o) => o.value),
      path.map((o) => o.label)
    );
    close();
  }

  function choose(col: number, row: number) {
    const opt = columns[col]?.[row];
    if (!opt || opt.disabled) return;
    const path = [...activeOpts.slice(0, col), opt];
    setActive(path.map((o) => o.value));
    if (!opt.children?.length) commit(path);
    else {
      if (changeOnSelect) onChange(path.map((o) => o.value), path.map((o) => o.label));
      setFocus({ col: col + 1, row: 0 });
    }
  }

  function onPanelKeyDown(e: KeyboardEvent) {
    if (query) return;
    const col = columns[focus.col] ?? [];
    const move = (row: number) => setFocus({ col: focus.col, row: (row + col.length) % col.length });
    if (e.key === "ArrowDown") move(focus.row + 1);
    else if (e.key === "ArrowUp") move(focus.row - 1);
    else if (e.key === "ArrowRight" || e.key === "Enter") {
      const opt = col[focus.row];
      if (opt?.children?.length && e.key === "ArrowRight") {
        setActive([...activeOpts.slice(0, focus.col), opt].map((o) => o.value));
        setFocus({ col: focus.col + 1, row: 0 });
      } else choose(focus.col, focus.row);
    } else if (e.key === "ArrowLeft" && focus.col > 0) {
      const parentRow = (columns[focus.col - 1] ?? []).findIndex((o) => o.value === active[focus.col - 1]);
      setFocus({ col: focus.col - 1, row: Math.max(0, parentRow) });
    } else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
  }

  return (
    <div ref={rootRef} className="relative w-full max-w-md">
      <label htmlFor={`${id}-btn`} className="mb-1 block text-sm font-medium text-slate-800">
        {label}
      </label>
      <button
        ref={buttonRef}
        id={`${id}-btn`}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPanel())}
        onKeyDown={(e) => e.key === "ArrowDown" && !open && (e.preventDefault(), openPanel())}
        className="flex w-full items-center justify-between rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <span className={display ? "text-slate-900" : "text-slate-400"}>{display || placeholder}</span>
        <span aria-hidden className="text-slate-400">
          ▾
        </span>
      </button>
      {open && (
        <div ref={panelRef} role="dialog" aria-label={label} onKeyDown={onPanelKeyDown} className="absolute left-0 z-50 mt-1 rounded-md border border-slate-200 bg-white shadow-lg">
          {searchable && (
            <div className="border-b border-slate-100 p-2">
              <input
                aria-label="候補を検索"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), close())}
                placeholder="検索"
                className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
              />
            </div>
          )}
          {query ? (
            <ul role="listbox" aria-label="検索結果" className="max-h-64 min-w-64 overflow-auto p-1">
              {results.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">該当なし</li>}
              {results.map((p) => (
                <li key={p.map((o) => o.value).join("/")} role="option" aria-selected={false}>
                  <button type="button" onClick={() => commit(p)} className="w-full rounded px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100 focus:bg-slate-100 focus:outline-none">
                    {p.map((o) => o.label).join(separator)}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex max-w-[calc(100vw-2rem)] overflow-x-auto">
              {columns.map((col, c) => (
                <ul key={c} role="listbox" aria-label={c === 0 ? label : activeOpts[c - 1]?.label} className="max-h-64 w-44 shrink-0 overflow-auto border-r border-slate-100 p-1 last:border-r-0">
                  {col.map((o, r) => {
                    const isActive = active[c] === o.value;
                    return (
                      <li
                        key={o.value}
                        role="option"
                        data-cell={`${c}-${r}`}
                        tabIndex={focus.col === c && focus.row === r ? 0 : -1}
                        aria-selected={isActive}
                        aria-disabled={o.disabled || undefined}
                        onClick={() => {
                          setFocus({ col: c, row: r });
                          choose(c, r);
                        }}
                        className={[
                          "flex cursor-pointer items-center justify-between rounded px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500",
                          o.disabled ? "cursor-not-allowed text-slate-300" : isActive ? "bg-blue-50 font-medium text-blue-800" : "text-slate-700 hover:bg-slate-100",
                        ].join(" ")}
                      >
                        {o.label}
                        {o.children?.length ? <span aria-hidden>›</span> : null}
                      </li>
                    );
                  })}
                </ul>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
