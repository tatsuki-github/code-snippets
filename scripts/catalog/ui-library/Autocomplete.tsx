/**
 * Autocomplete — 自由に入力でき、入力に合う候補を下に出す欄（候補を選んでも値はただの文字列）
 *
 * 設計参考: Base UI Autocomplete, Ant Design AutoComplete, Mantine Autocomplete, HeroUI Autocomplete
 * - 「一覧から選ばせる」Combobox / Select と違い、候補にない文字もそのまま値になる（検索語・住所・タグ名など）
 * - WAI-ARIA の combobox（aria-autocomplete="list"）: ↑↓ で候補を移り、Enter で入れる、Esc で閉じる（閉じた状態の Esc で消去）
 * - 絞り込みは全角・半角と大文字・小文字の違いを無視し、前方一致を先に並べる。一致部分を太字にする
 * - 候補を押してもフォーカスは入力欄に残る（mousedown を止める）。limit で表示件数を抑える
 */

import {
  InputHTMLAttributes,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

export interface AutocompleteItem {
  value: string;
  description?: ReactNode;
}
type ItemLike = string | AutocompleteItem;

const toItem = (i: ItemLike): AutocompleteItem =>
  typeof i === "string" ? { value: i } : i;

/** 比較用に正規化（全角英数 → 半角、小文字化、カタカナ → ひらがな） */
export function normalizeText(s: string) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** 入力に合う候補（前方一致 → 部分一致の順。空の入力なら先頭から） */
export function filterSuggestions(
  items: ItemLike[],
  query: string,
  limit = 8,
): AutocompleteItem[] {
  const q = normalizeText(query.trim());
  const all = items.map(toItem);
  if (!q) return all.slice(0, limit);
  const prefix: AutocompleteItem[] = [];
  const partial: AutocompleteItem[] = [];
  for (const item of all) {
    const v = normalizeText(item.value);
    if (v.startsWith(q)) prefix.push(item);
    else if (v.includes(q)) partial.push(item);
  }
  return [...prefix, ...partial].slice(0, limit);
}

/** 一致した位置で分ける（太字表示用）。正規化で長さが変わる文字があれば分けない */
export function splitMatch(
  text: string,
  query: string,
): [string, string, string] {
  const q = normalizeText(query.trim());
  const n = normalizeText(text);
  const at = q ? n.indexOf(q) : -1;
  if (at < 0 || n.length !== text.length) return [text, "", ""];
  return [
    text.slice(0, at),
    text.slice(at, at + q.length),
    text.slice(at + q.length),
  ];
}

export interface AutocompleteProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange" | "onSelect"
> {
  items: ItemLike[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** 候補を選んだとき */
  onItemSelect?: (value: string) => void;
  label?: ReactNode;
  limit?: number;
  /** フォーカスしただけで候補を開く */
  openOnFocus?: boolean;
  /** 独自の絞り込み */
  filter?: (items: ItemLike[], query: string) => AutocompleteItem[];
  emptyText?: ReactNode;
}

export function Autocomplete({
  items,
  value,
  defaultValue = "",
  onChange,
  onItemSelect,
  label,
  limit = 8,
  openOnFocus = false,
  filter,
  emptyText,
  id: idProp,
  className = "",
  onKeyDown,
  onBlur,
  onFocus,
  ...rest
}: AutocompleteProps) {
  const auto = useId();
  const id = idProp ?? auto;
  const listId = `${id}-list`;
  const [inner, setInner] = useState(defaultValue);
  const text = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);
  const suggestions = filter
    ? filter(items, text)
    : filterSuggestions(items, text, limit);
  const visible = open && (suggestions.length > 0 || !!emptyText);
  const optionId = (i: number) => `${id}-opt-${i}`;

  useEffect(() => {
    if (active < 0) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  const setText = (v: string) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
  };
  const choose = (i: number) => {
    const item = suggestions[i];
    if (!item) return;
    setText(item.value);
    onItemSelect?.(item.value);
    setOpen(false);
    setActive(-1);
  };

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    const n = suggestions.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(n ? (e.key === "ArrowDown" ? 0 : n - 1) : -1);
        return;
      }
      if (!n) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      // 端から先は「どれも選ばない（入力した文字のまま）」を挟んで一周する
      setActive((a) => {
        if (a === -1) return step === 1 ? 0 : n - 1;
        const next = a + step;
        return next >= n || next < 0 ? -1 : next;
      });
    } else if (e.key === "Enter") {
      if (open && active >= 0) {
        e.preventDefault();
        choose(active);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (text) {
        e.preventDefault();
        setText("");
      }
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className={`relative w-full text-sm ${className}`}>
      {label && (
        <label htmlFor={id} className="mb-1 block font-medium text-slate-800">
          {label}
        </label>
      )}
      <input
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={listId}
        aria-activedescendant={
          visible && active >= 0 ? optionId(active) : undefined
        }
        autoComplete="off"
        value={text}
        {...rest}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={(e) => {
          onFocus?.(e);
          if (openOnFocus) setOpen(true);
        }}
        onBlur={(e) => {
          onBlur?.(e);
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={handleKey}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
      />
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={typeof label === "string" ? `${label}の候補` : "候補"}
        hidden={!visible}
        className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg"
      >
        {suggestions.map((item, i) => {
          const [a, b, c] = splitMatch(item.value, text);
          return (
            <li
              key={item.value}
              id={optionId(i)}
              data-index={i}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
              className={`cursor-pointer px-3 py-1.5 ${i === active ? "bg-indigo-50 text-indigo-900" : "text-slate-700"}`}
            >
              <span>
                {a}
                {b && <strong className="font-semibold">{b}</strong>}
                {c}
              </span>
              {item.description && (
                <span className="block text-xs text-slate-500">
                  {item.description}
                </span>
              )}
            </li>
          );
        })}
        {suggestions.length === 0 && emptyText && (
          <li role="presentation" className="px-3 py-1.5 text-slate-400">
            {emptyText}
          </li>
        )}
      </ul>
    </div>
  );
}
