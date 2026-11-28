/**
 * Listbox — 開閉せずに常に見えている選択リスト（設定画面の一覧・左右の割り当て・メール振り分け先など）
 *
 * 設計参考: Headless UI Listbox, HeroUI ListBox, Chakra UI Listbox, WAI-ARIA APG Listbox
 * - フォーカスはリスト本体の 1 か所だけ（aria-activedescendant 方式）。↑↓・Home / End・先頭文字（続けて打つと語で検索）で移る
 * - 単一選択は「移動 = 選択」（selectionFollowsFocus で切替可）。複数選択は Space / Enter で切り替え、Ctrl+A で全選択
 * - group を持つ項目は見出し付きのまとまり（role="group" + aria-labelledby）にする。無効な項目は飛ばす
 * - 値は常に value の配列（単一選択でも [値]）。制御・非制御どちらでも使える
 */

import {
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

export interface ListboxOption {
  value: string;
  label: string;
  description?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  group?: string;
}

/** 有効な項目の中で delta だけ動かした位置（端で止まる。from=-1 なら最初の有効な項目） */
export function moveIndex(
  options: ListboxOption[],
  from: number,
  delta: 1 | -1,
): number {
  if (from < 0) return edgeIndex(options, delta === 1 ? "first" : "last");
  for (let i = from + delta; i >= 0 && i < options.length; i += delta)
    if (!options[i].disabled) return i;
  return from;
}

export function edgeIndex(
  options: ListboxOption[],
  edge: "first" | "last",
): number {
  const idx = options
    .map((o, i) => (o.disabled ? -1 : i))
    .filter((i) => i >= 0);
  return idx.length ? (edge === "first" ? idx[0] : idx[idx.length - 1]) : -1;
}

/** 先頭文字検索。同じ文字の連打は、その文字で始まる項目を順に回る */
export function typeaheadIndex(
  options: ListboxOption[],
  query: string,
  from: number,
): number {
  const q = query.toLowerCase();
  if (!q) return -1;
  const repeated = q.length > 1 && [...q].every((c) => c === q[0]);
  const needle = repeated ? q[0] : q;
  const start = repeated || q.length === 1 ? from + 1 : Math.max(from, 0);
  for (let k = 0; k < options.length; k++) {
    const i = (start + k) % options.length;
    const o = options[i];
    if (!o.disabled && o.label.toLowerCase().startsWith(needle)) return i;
  }
  return -1;
}

/** group ごとにまとめる（最初に出た順） */
export function groupOptions(options: ListboxOption[]) {
  const groups: {
    group?: string;
    items: { option: ListboxOption; index: number }[];
  }[] = [];
  options.forEach((option, index) => {
    const last = groups[groups.length - 1];
    const found =
      option.group === undefined
        ? last && last.group === undefined
          ? last
          : undefined
        : groups.find((g) => g.group === option.group);
    if (found) found.items.push({ option, index });
    else groups.push({ group: option.group, items: [{ option, index }] });
  });
  return groups;
}

/** 選択の更新 */
export function nextSelection(
  mode: "single" | "multiple",
  selected: string[],
  value: string,
  disallowEmpty = false,
): string[] {
  if (mode === "single")
    return selected[0] === value && !disallowEmpty ? [] : [value];
  if (selected.includes(value))
    return disallowEmpty && selected.length === 1
      ? selected
      : selected.filter((v) => v !== value);
  return [...selected, value];
}

export interface ListboxProps {
  options: ListboxOption[];
  selectionMode?: "single" | "multiple";
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[]) => void;
  label?: ReactNode;
  "aria-label"?: string;
  selectionFollowsFocus?: boolean;
  disallowEmptySelection?: boolean;
  emptyContent?: ReactNode;
  className?: string;
  maxHeight?: number;
}

export function Listbox({
  options: rawOptions,
  selectionMode = "single",
  value,
  defaultValue = [],
  onChange,
  label,
  "aria-label": ariaLabel,
  selectionFollowsFocus = selectionMode === "single",
  disallowEmptySelection = selectionMode === "single",
  emptyContent = "項目がありません",
  className = "",
  maxHeight = 288,
}: ListboxProps) {
  const id = useId();
  // 見出しごとに並べ直した順を、キー操作の順にもする
  const options = groupOptions(rawOptions).flatMap((g) =>
    g.items.map((x) => x.option),
  );
  const [inner, setInner] = useState(defaultValue);
  const selected = value ?? inner;
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({
    text: "",
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });
  const optionId = (i: number) => `${id}-opt-${i}`;

  useEffect(() => () => clearTimeout(typed.current.timer), []);
  useEffect(() => {
    if (active >= 0)
      document
        .getElementById(optionId(active))
        ?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const commit = (next: string[]) => {
    if (value === undefined) setInner(next);
    onChange?.(next);
  };
  const toggle = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    commit(
      nextSelection(selectionMode, selected, o.value, disallowEmptySelection),
    );
  };
  const focusTo = (i: number) => {
    if (i < 0) return;
    setActive(i);
    if (
      selectionFollowsFocus &&
      selectionMode === "single" &&
      !options[i].disabled &&
      selected[0] !== options[i].value
    )
      commit([options[i].value]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowUp") {
      e.preventDefault();
      focusTo(moveIndex(options, active, k === "ArrowDown" ? 1 : -1));
    } else if (k === "Home" || k === "End") {
      e.preventDefault();
      focusTo(edgeIndex(options, k === "Home" ? "first" : "last"));
    } else if (k === " " || k === "Enter") {
      if (active < 0) return;
      e.preventDefault();
      if (
        selectionMode === "single" &&
        selected[0] === options[active]?.value &&
        disallowEmptySelection
      )
        return;
      toggle(active);
    } else if (
      (e.ctrlKey || e.metaKey) &&
      k.toLowerCase() === "a" &&
      selectionMode === "multiple"
    ) {
      e.preventDefault();
      const enabled = options.filter((o) => !o.disabled).map((o) => o.value);
      commit(
        enabled.every((v) => selected.includes(v))
          ? selected.filter((v) => !enabled.includes(v))
          : [...new Set([...selected, ...enabled])],
      );
    } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = typed.current;
      t.text += k;
      clearTimeout(t.timer);
      t.timer = setTimeout(() => (t.text = ""), 500);
      const i = typeaheadIndex(options, t.text, active);
      if (i >= 0) focusTo(i);
    }
  };

  const groups = groupOptions(options);
  return (
    <div className={`w-full text-sm ${className}`}>
      {label && (
        <div id={`${id}-label`} className="mb-1 font-medium text-slate-800">
          {label}
        </div>
      )}
      <div
        ref={listRef}
        role="listbox"
        tabIndex={options.length ? 0 : -1}
        aria-labelledby={label ? `${id}-label` : undefined}
        aria-label={label ? undefined : ariaLabel}
        aria-multiselectable={selectionMode === "multiple" || undefined}
        aria-activedescendant={active >= 0 ? optionId(active) : undefined}
        onKeyDown={onKeyDown}
        onFocus={() => {
          if (active >= 0) return;
          const first = options.findIndex(
            (o) => selected.includes(o.value) && !o.disabled,
          );
          setActive(first >= 0 ? first : edgeIndex(options, "first"));
        }}
        style={{ maxHeight }}
        className="overflow-auto rounded-lg border border-slate-200 bg-white p-1 outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        {options.length === 0 && (
          <div className="px-3 py-6 text-center text-slate-400">
            {emptyContent}
          </div>
        )}
        {groups.map((g, gi) => {
          const rows = g.items.map(({ option: o, index: i }) => {
            const isSel = selected.includes(o.value);
            return (
              <div
                key={o.value}
                id={optionId(i)}
                role="option"
                aria-selected={isSel}
                aria-disabled={o.disabled || undefined}
                data-active={i === active || undefined}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (o.disabled) return;
                  setActive(i);
                  listRef.current?.focus();
                  toggle(i);
                }}
                className={`flex cursor-pointer items-start gap-2 rounded-md px-2.5 py-1.5 ${i === active ? "bg-slate-100" : ""} ${
                  o.disabled ? "cursor-not-allowed opacity-40" : ""
                } ${isSel ? "text-indigo-700" : "text-slate-700"}`}
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 w-4 shrink-0 text-center"
                >
                  {isSel ? "✓" : ""}
                </span>
                {o.icon && (
                  <span aria-hidden="true" className="mt-0.5 shrink-0">
                    {o.icon}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate">{o.label}</span>
                  {o.description && (
                    <span className="block text-xs text-slate-500">
                      {o.description}
                    </span>
                  )}
                </span>
              </div>
            );
          });
          if (g.group === undefined) return <div key={`g-${gi}`}>{rows}</div>;
          return (
            <div
              key={`g-${gi}`}
              role="group"
              aria-labelledby={`${id}-group-${gi}`}
              className={gi > 0 ? "mt-1 border-t border-slate-100 pt-1" : ""}
            >
              <div
                id={`${id}-group-${gi}`}
                role="presentation"
                className="px-2.5 py-1 text-xs font-semibold text-slate-500"
              >
                {g.group}
              </div>
              {rows}
            </div>
          );
        })}
      </div>
    </div>
  );
}
