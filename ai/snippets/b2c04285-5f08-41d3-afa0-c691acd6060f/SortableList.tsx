/**
 * SortableList — ドラッグ＆ドロップとキーボードで並べ替えできるリスト
 *
 * 設計参考: Vuetify v-list(draggable 相当), dnd-kit の sortable 例（依存なしで実装）
 * - HTML5 ドラッグ + 「ハンドルにフォーカスして Alt+↑/↓」で移動（アクセシビリティ対応）
 * - items と renderItem は呼び出し側が管理。onReorder に新しい配列を返す
 */

import { KeyboardEvent, ReactNode, useState } from "react";

interface SortableListProps<T> {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  onReorder: (items: T[]) => void;
  className?: string;
}

function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function SortableList<T>({ items, getKey, renderItem, onReorder, className = "" }: SortableListProps<T>) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");

  function onHandleKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const to = index + (e.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= items.length) return;
    onReorder(move(items, index, to));
    setAnnounce(`${to + 1} 番目に移動しました`);
    // React のイベントは非同期処理の前に currentTarget を取り出しておく（後では null になる）
    const list = e.currentTarget.closest("ul");
    requestAnimationFrame(() => list?.querySelectorAll<HTMLButtonElement>("button[data-handle]")[to]?.focus());
  }

  return (
    <>
      <ul className={["space-y-2", className].join(" ")}>
        {items.map((item, i) => (
          <li
            key={getKey(item)}
            draggable
            onDragStart={() => setDragIndex(i)}
            onDragOver={(e) => {
              e.preventDefault();
              setOverIndex(i);
            }}
            onDrop={() => {
              if (dragIndex !== null) onReorder(move(items, dragIndex, i));
              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
            }}
            className={["flex items-center gap-3 rounded-lg border bg-white px-3 py-2 shadow-sm", dragIndex === i ? "opacity-40" : "", overIndex === i && dragIndex !== null && dragIndex !== i ? "border-blue-500" : "border-slate-200"].join(" ")}
          >
            <button type="button" data-handle aria-label={`並べ替え（Alt+↑↓）: ${i + 1}番目`} onKeyDown={(e) => onHandleKey(e, i)} className="cursor-grab select-none rounded px-1 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              ⋮⋮
            </button>
            <div className="min-w-0 flex-1 text-sm text-slate-800">{renderItem(item, i)}</div>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
    </>
  );
}
