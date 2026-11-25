/**
 * TreeSelect — 階層の選択肢をツリーで開き、チェックで複数選ぶドロップダウン（部署・カテゴリ・権限の選択）
 *
 * 設計参考: Ant Design TreeSelect(treeCheckable), Material UI RichTreeView(checkboxSelection)
 * - 親をチェックすると配下の末端がすべて選ばれ、一部だけなら親は「一部選択」（aria-checked="mixed"）
 * - 値は末端（葉）の value の配列で持つ。表示は「すべて選ばれた親」はまとめて親の名前で出す
 * - 検索語に一致した項目と、その祖先だけを残して表示する（祖先は自動で展開）
 * - ツリーは ↑↓ で移動、→ で展開 / 子へ、← で折りたたみ / 親へ、Space でチェック、Esc で閉じる
 */

import { KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";

export interface TreeNode {
  value: string;
  label: string;
  children?: TreeNode[];
  disabled?: boolean;
}

export type CheckState = "checked" | "unchecked" | "mixed";

/** 配下の末端（自分が末端なら自分）。無効な項目は除く */
export function leavesOf(node: TreeNode): string[] {
  if (node.disabled) return [];
  if (!node.children?.length) return [node.value];
  return node.children.flatMap(leavesOf);
}

export function checkState(node: TreeNode, selected: ReadonlySet<string>): CheckState {
  const leaves = leavesOf(node);
  if (leaves.length === 0) return "unchecked";
  const n = leaves.filter((v) => selected.has(v)).length;
  return n === 0 ? "unchecked" : n === leaves.length ? "checked" : "mixed";
}

/** ノードのチェックを切り替えた後の選択（全選択なら全解除、それ以外は全選択） */
export function toggleNode(node: TreeNode, selected: string[]): string[] {
  const leaves = leavesOf(node);
  const set = new Set(selected);
  const all = leaves.every((v) => set.has(v));
  leaves.forEach((v) => (all ? set.delete(v) : set.add(v)));
  return [...set];
}

/** 検索語に一致するノードとその祖先だけを残す。一致したノードの子はすべて残す */
export function filterTree(nodes: TreeNode[], query: string): TreeNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;
  return nodes.flatMap((n) => {
    if (n.label.toLowerCase().includes(q)) return [n];
    const kids = filterTree(n.children ?? [], q);
    return kids.length ? [{ ...n, children: kids }] : [];
  });
}

/** 表示用の要約: すべて選ばれた親はまとめて親の名前で返す */
export function summarizeSelection(nodes: TreeNode[], selected: ReadonlySet<string>): string[] {
  return nodes.flatMap((n) => {
    const s = checkState(n, selected);
    if (s === "checked") return [n.label];
    if (s === "mixed") return summarizeSelection(n.children ?? [], selected);
    return [];
  });
}

interface Row {
  node: TreeNode;
  depth: number;
  parent: string | null;
}

function visibleRows(nodes: TreeNode[], expanded: ReadonlySet<string>, depth = 0, parent: string | null = null): Row[] {
  return nodes.flatMap((node) => [{ node, depth, parent }, ...(node.children?.length && expanded.has(node.value) ? visibleRows(node.children, expanded, depth + 1, node.value) : [])]);
}

interface TreeSelectProps {
  nodes: TreeNode[];
  value: string[];
  onChange: (leaves: string[]) => void;
  label: string;
  placeholder?: string;
  /** 最初から展開しておく階層の深さ */
  defaultExpandDepth?: number;
}

function initialExpanded(nodes: TreeNode[], depth: number, d = 0): string[] {
  if (d >= depth) return [];
  return nodes.flatMap((n) => (n.children?.length ? [n.value, ...initialExpanded(n.children, depth, d + 1)] : []));
}

function allParents(nodes: TreeNode[]): string[] {
  return nodes.flatMap((n) => (n.children?.length ? [n.value, ...allParents(n.children)] : []));
}

export function TreeSelect({ nodes, value, onChange, label, placeholder = "選択してください", defaultExpandDepth = 1 }: TreeSelectProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(() => new Set(initialExpanded(nodes, defaultExpandDepth)));
  const [focused, setFocused] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const treeRef = useRef<HTMLUListElement>(null);
  const selected = useMemo(() => new Set(value), [value]);

  const shown = useMemo(() => filterTree(nodes, query), [nodes, query]);
  // 検索中は一致した祖先をすべて展開して見せる
  const effectiveExpanded = useMemo(() => (query ? new Set(allParents(shown)) : expanded), [query, shown, expanded]);
  const rows = visibleRows(shown, effectiveExpanded);
  const summary = summarizeSelection(nodes, selected);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const focusRow = (v: string) => {
    setFocused(v);
    Array.from(treeRef.current?.querySelectorAll<HTMLElement>("[data-value]") ?? [])
      .find((el) => el.dataset.value === v)
      ?.focus();
  };

  function onTreeKeyDown(e: KeyboardEvent) {
    const pos = rows.findIndex((r) => r.node.value === focused);
    const row = rows[pos];
    if (!row) return;
    const hasKids = !!row.node.children?.length;
    if (e.key === "ArrowDown") rows[pos + 1] && focusRow(rows[pos + 1].node.value);
    else if (e.key === "ArrowUp") rows[pos - 1] && focusRow(rows[pos - 1].node.value);
    else if (e.key === "ArrowRight") {
      if (hasKids && !effectiveExpanded.has(row.node.value)) setExpanded((s) => new Set(s).add(row.node.value));
      else if (hasKids && rows[pos + 1]) focusRow(rows[pos + 1].node.value);
    } else if (e.key === "ArrowLeft") {
      if (hasKids && effectiveExpanded.has(row.node.value) && !query)
        setExpanded((s) => {
          const n = new Set(s);
          n.delete(row.node.value);
          return n;
        });
      else if (row.parent) focusRow(row.parent);
    } else if (e.key === " " || e.key === "Enter") !row.node.disabled && onChange(toggleNode(row.node, value));
    else if (e.key === "Escape") {
      setOpen(false);
      buttonRef.current?.focus();
    } else return;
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
        aria-haspopup="tree"
        aria-expanded={open}
        aria-controls={`${id}-tree`}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[2.5rem] w-full flex-wrap items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {summary.length === 0 ? (
          <span className="px-1 text-slate-400">{placeholder}</span>
        ) : (
          summary.map((s) => (
            <span key={s} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
              {s}
            </span>
          ))
        )}
      </button>
      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-md border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-slate-100 p-2">
            <input aria-label="項目を検索" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="検索" className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-sm" />
            {value.length > 0 && (
              <button type="button" onClick={() => onChange([])} className="whitespace-nowrap text-xs text-blue-700 hover:underline">
                すべて解除
              </button>
            )}
          </div>
          <ul ref={treeRef} id={`${id}-tree`} role="tree" aria-label={label} aria-multiselectable onKeyDown={onTreeKeyDown} className="max-h-72 overflow-auto p-1">
            {rows.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">該当なし</li>}
            {rows.map(({ node, depth }, i) => {
              const state = checkState(node, selected);
              const hasKids = !!node.children?.length;
              const isOpen = effectiveExpanded.has(node.value);
              const tabbable = focused ? focused === node.value : i === 0;
              return (
                <li
                  key={node.value}
                  role="treeitem"
                  data-value={node.value}
                  aria-level={depth + 1}
                  aria-expanded={hasKids ? isOpen : undefined}
                  aria-checked={state === "mixed" ? "mixed" : state === "checked"}
                  aria-disabled={node.disabled || undefined}
                  tabIndex={tabbable ? 0 : -1}
                  onFocus={() => setFocused(node.value)}
                  onClick={() => !node.disabled && onChange(toggleNode(node, value))}
                  style={{ paddingLeft: `${depth * 1.25 + 0.25}rem` }}
                  className={["flex cursor-pointer items-center gap-1.5 rounded py-1 pr-2 text-sm outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500", node.disabled ? "cursor-not-allowed text-slate-300" : "text-slate-700 hover:bg-slate-50"].join(" ")}
                >
                  <span
                    aria-hidden
                    onClick={(e) => {
                      if (!hasKids || query) return;
                      e.stopPropagation();
                      setExpanded((s) => {
                        const n = new Set(s);
                        if (n.has(node.value)) n.delete(node.value);
                        else n.add(node.value);
                        return n;
                      });
                    }}
                    className={["inline-flex w-4 justify-center text-slate-400 transition-transform", hasKids && isOpen ? "rotate-90" : "", hasKids ? "" : "invisible"].join(" ")}
                  >
                    ›
                  </span>
                  <span
                    aria-hidden
                    className={[
                      "inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] text-white",
                      state === "unchecked" ? "border-slate-400 bg-white" : "border-blue-600 bg-blue-600",
                    ].join(" ")}
                  >
                    {state === "checked" ? "✓" : state === "mixed" ? "−" : ""}
                  </span>
                  {node.label}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
