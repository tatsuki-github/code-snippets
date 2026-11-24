/**
 * TransferList — 左右のリスト間で項目を移す（権限・メンバー・表示列の割り当て）
 *
 * 設計参考: Material UI Transfer List, Ant Design Transfer
 * - 各リストで複数選択（Shift+クリックで範囲選択）し、＞ / ＜ で移動。≫ / ≪ は表示中の全件を移動
 * - 各リストに絞り込み欄。全件移動は「絞り込みで見えている項目」だけを対象にする
 * - 右側（選択済み）の順序は value の順を保ち、移した項目は末尾に足す
 */

import { MouseEvent, useState } from "react";

export interface TransferItem {
  value: string;
  label: string;
  disabled?: boolean;
}

/** 選択した項目を value に追加・削除した結果。無効な項目は動かさない */
export function moveItems(value: string[], items: TransferItem[], picked: string[], direction: "right" | "left"): string[] {
  const movable = new Set(items.filter((i) => !i.disabled && picked.includes(i.value)).map((i) => i.value));
  if (direction === "left") return value.filter((v) => !movable.has(v));
  return [...value, ...items.filter((i) => movable.has(i.value) && !value.includes(i.value)).map((i) => i.value)];
}

export const filterItems = (items: TransferItem[], query: string) => {
  const q = query.trim().toLowerCase();
  return q ? items.filter((i) => i.label.toLowerCase().includes(q)) : items;
};

interface PaneProps {
  title: string;
  visible: TransferItem[];
  checked: string[];
  setChecked: (v: string[]) => void;
  query: string;
  setQuery: (q: string) => void;
}

function Pane({ title, visible, checked, setChecked, query, setQuery }: PaneProps) {
  const [anchor, setAnchor] = useState<number | null>(null);

  const click = (e: MouseEvent, index: number) => {
    const item = visible[index]!;
    if (item.disabled) return;
    if (e.shiftKey && anchor !== null && anchor < visible.length) {
      const [a, b] = anchor < index ? [anchor, index] : [index, anchor];
      const range = visible.slice(a, b + 1).filter((i) => !i.disabled).map((i) => i.value);
      setChecked([...new Set([...checked, ...range])]);
    } else {
      setChecked(checked.includes(item.value) ? checked.filter((v) => v !== item.value) : [...checked, item.value]);
      setAnchor(index);
    }
  };

  const visibleChecked = visible.filter((i) => checked.includes(i.value)).length;
  return (
    <section className="flex w-full min-w-0 flex-col rounded-lg border border-slate-200 bg-white sm:w-64" aria-label={title}>
      <header className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <span className="text-xs text-slate-500">
          {visibleChecked}/{visible.length}
        </span>
      </header>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="絞り込み" aria-label={`${title}を絞り込む`} className="mx-2 mt-2 rounded border border-slate-200 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none" />
      <ul className="m-2 h-56 overflow-auto">
        {visible.map((item, i) => (
          <li key={item.value}>
            <label
              className={`flex select-none items-center gap-2 rounded px-2 py-1 text-sm ${item.disabled ? "text-slate-300" : "cursor-pointer text-slate-800 hover:bg-slate-50"}`}
              onClick={(e) => {
                e.preventDefault();
                click(e, i);
              }}
            >
              <input
                type="checkbox"
                checked={checked.includes(item.value)}
                disabled={item.disabled}
                onChange={() => {}} // Space キーのクリックも label の onClick に届き、そこで切り替える
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              {item.label}
            </label>
          </li>
        ))}
        {visible.length === 0 && <li className="px-2 py-1 text-sm text-slate-400">項目なし</li>}
      </ul>
    </section>
  );
}

interface TransferListProps {
  items: TransferItem[];
  /** 右側（選択済み）に入っている項目の value */
  value: string[];
  onChange: (value: string[]) => void;
  titles?: [string, string];
  className?: string;
}

export function TransferList({ items, value, onChange, titles = ["候補", "選択済み"], className = "" }: TransferListProps) {
  const [leftChecked, setLeftChecked] = useState<string[]>([]);
  const [rightChecked, setRightChecked] = useState<string[]>([]);
  const [leftQuery, setLeftQuery] = useState("");
  const [rightQuery, setRightQuery] = useState("");
  const byValue = new Map(items.map((i) => [i.value, i]));
  const left = items.filter((i) => !value.includes(i.value));
  const right = value.map((v) => byValue.get(v)).filter((i): i is TransferItem => !!i);
  const leftVisible = filterItems(left, leftQuery);
  const rightVisible = filterItems(right, rightQuery);

  const toRight = (picked: string[]) => {
    onChange(moveItems(value, left, picked, "right"));
    setLeftChecked((c) => c.filter((v) => !picked.includes(v)));
  };
  const toLeft = (picked: string[]) => {
    onChange(moveItems(value, right, picked, "left"));
    setRightChecked((c) => c.filter((v) => !picked.includes(v)));
  };
  const btn = "rounded border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className={`flex flex-col items-stretch gap-3 sm:flex-row sm:items-center ${className}`}>
      <Pane title={titles[0]} visible={leftVisible} checked={leftChecked} setChecked={setLeftChecked} query={leftQuery} setQuery={setLeftQuery} />
      <div className="flex justify-center gap-2 sm:flex-col">
        <button type="button" className={btn} aria-label="表示中をすべて右へ" onClick={() => toRight(leftVisible.map((i) => i.value))} disabled={leftVisible.every((i) => i.disabled)}>
          ≫
        </button>
        <button type="button" className={btn} aria-label="選択した項目を右へ" onClick={() => toRight(leftChecked)} disabled={leftChecked.length === 0}>
          ＞
        </button>
        <button type="button" className={btn} aria-label="選択した項目を左へ" onClick={() => toLeft(rightChecked)} disabled={rightChecked.length === 0}>
          ＜
        </button>
        <button type="button" className={btn} aria-label="表示中をすべて左へ" onClick={() => toLeft(rightVisible.map((i) => i.value))} disabled={rightVisible.every((i) => i.disabled)}>
          ≪
        </button>
      </div>
      <Pane title={titles[1]} visible={rightVisible} checked={rightChecked} setChecked={setRightChecked} query={rightQuery} setQuery={setRightQuery} />
    </div>
  );
}
