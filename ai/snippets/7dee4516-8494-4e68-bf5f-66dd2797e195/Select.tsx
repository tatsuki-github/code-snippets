/**
 * Select — ボタンから開く選択リスト（ネイティブの select では作れない見た目・グループ・説明付きの選択肢）
 *
 * 設計参考: shadcn/ui Select, WAI-ARIA APG「Select-Only Combobox」
 * - トリガーは role="combobox"（aria-expanded / aria-controls）。リストは role="listbox" で、選択中の項目は aria-activedescendant
 * - 閉じているとき: Enter・Space・↑↓ で開く。文字を打つとその文字で始まる項目を選んで開く
 * - 開いているとき: ↑↓ で移動（無効な項目は飛ばす）、Home / End、Enter・Space で決定、Esc で閉じる、文字で先頭一致へ移動
 * - 外側のクリックや Tab で閉じ、決定・Esc のあとはトリガーへフォーカスを戻す
 * - name を渡すと hidden input に値を入れるので、ふつうのフォーム送信でも値が届く
 * - SelectValue の表示名は items（値 → 表示名）から引く。閉じている間は選択肢を描画しないため
 */

import {
  createContext,
  HTMLAttributes,
  KeyboardEvent,
  ReactNode,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type SelectItems =
  Record<string, ReactNode> | { value: string; label: ReactNode }[];

const labelOf = (items: SelectItems | undefined, value: string): ReactNode => {
  if (!items) return value;
  if (Array.isArray(items))
    return items.find((i) => i.value === value)?.label ?? value;
  return items[value] ?? value;
};

/** 先頭一致で次の項目を探す（いまの項目の次から一周）。大文字小文字・全角半角は区別しない */
export function typeaheadMatch(
  options: { value: string; text: string }[],
  query: string,
  from: string | null,
) {
  const q = query.normalize("NFKC").toLowerCase();
  if (!q || options.length === 0) return null;
  const start = Math.max(
    0,
    options.findIndex((o) => o.value === from),
  );
  // 同じ文字の連打（「ああ」「tt」）はその文字で始まる次の候補へ進む。違う文字の並びは先頭一致で探す
  const repeated = Array.from(q).every((ch) => ch === q[0]);
  const key = repeated ? q[0] : q;
  const offset = repeated ? 1 : 0;
  for (let k = 0; k < options.length; k++) {
    const o = options[(start + offset + k) % options.length];
    if (o.text.normalize("NFKC").toLowerCase().startsWith(key)) return o.value;
  }
  return null;
}

type OpenTarget = "selected" | "first" | "last" | { query: string };

type Ctx = {
  value: string | null;
  select: (v: string) => void;
  open: boolean;
  setOpen: (v: boolean, focusTrigger?: boolean) => void;
  highlighted: string | null;
  setHighlighted: (v: string | null) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
  /** 開いたときに強調する項目の決め方 */
  openTarget: RefObject<OpenTarget>;
  listId: string;
  optionId: (v: string) => string;
  items?: SelectItems;
  disabled: boolean;
  invalid: boolean;
};
const SelectContext = createContext<Ctx | null>(null);
const useSelect = () => {
  const c = useContext(SelectContext);
  if (!c) throw new Error("Select の部品は Select の中に置く");
  return c;
};

export interface SelectProps {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  /** 値 → 表示名。閉じているときの SelectValue の表示に使う */
  items?: SelectItems;
  name?: string;
  disabled?: boolean;
  invalid?: boolean;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function Select({
  value,
  defaultValue = null,
  onValueChange,
  items,
  name,
  disabled = false,
  invalid = false,
  required,
  className,
  children,
}: SelectProps) {
  const [inner, setInner] = useState<string | null>(defaultValue);
  const current = value === undefined ? inner : value;
  const [open, setOpenState] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const openTarget = useRef<OpenTarget>("selected");
  const rootRef = useRef<HTMLDivElement>(null);
  const base = useId();
  const listId = `${base}-list`;
  const optionId = useCallback(
    (v: string) => `${base}-opt-${encodeURIComponent(v).replace(/%/g, "_")}`,
    [base],
  );

  const setOpen = useCallback((v: boolean, focusTrigger = false) => {
    setOpenState(v);
    if (!v && focusTrigger) triggerRef.current?.focus();
  }, []);
  const select = useCallback(
    (v: string) => {
      if (value === undefined) setInner(v);
      onValueChange?.(v);
      setOpen(false, true);
    },
    [value, onValueChange, setOpen],
  );

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, setOpen]);

  return (
    <SelectContext.Provider
      value={{
        value: current,
        select,
        open,
        setOpen,
        highlighted,
        setHighlighted,
        triggerRef,
        listRef,
        openTarget,
        listId,
        optionId,
        items,
        disabled,
        invalid,
      }}
    >
      <div ref={rootRef} className={cx("relative inline-block", className)}>
        {children}
        {name !== undefined && (
          <input
            type="hidden"
            name={name}
            value={current ?? ""}
            required={required}
          />
        )}
      </div>
    </SelectContext.Provider>
  );
}

const enabledOptions = (list: HTMLElement | null) =>
  Array.from(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])
    .filter((o) => o.getAttribute("aria-disabled") !== "true")
    .map((o) => ({ value: o.dataset.value!, text: o.textContent ?? "" }));

export function SelectTrigger({
  className,
  children,
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
  id,
}: {
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  id?: string;
}) {
  const c = useSelect();
  const typed = useRef({ q: "", t: 0 });
  const openWith = (target: OpenTarget) => {
    c.openTarget.current = target;
    c.setOpen(true);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (c.disabled || c.open) return;
    if (
      e.key === "Enter" ||
      e.key === " " ||
      e.key === "ArrowDown" ||
      e.key === "ArrowUp"
    ) {
      e.preventDefault();
      openWith("selected");
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      openWith(e.key === "Home" ? "first" : "last");
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = Date.now();
      typed.current = {
        q: (t - typed.current.t < 600 ? typed.current.q : "") + e.key,
        t,
      };
      openWith({ query: typed.current.q });
    }
  };
  return (
    <button
      ref={c.triggerRef}
      id={id}
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={c.open}
      aria-controls={c.listId}
      aria-invalid={c.invalid || undefined}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      disabled={c.disabled}
      onClick={() => (c.open ? c.setOpen(false) : openWith("selected"))}
      onKeyDown={onKeyDown}
      className={cx(
        "flex h-9 w-full min-w-[10rem] items-center justify-between gap-2 rounded-md border bg-white px-3 text-left text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
        c.invalid
          ? "border-red-400 focus-visible:ring-red-500"
          : "border-slate-300 focus-visible:ring-blue-500",
        className,
      )}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <span aria-hidden="true" className="text-slate-400">
        ▾
      </span>
    </button>
  );
}

export function SelectValue({
  placeholder = "選択してください",
}: {
  placeholder?: ReactNode;
}) {
  const c = useSelect();
  return c.value === null || c.value === "" ? (
    <span className="text-slate-400">{placeholder}</span>
  ) : (
    <>{labelOf(c.items, c.value)}</>
  );
}

export function SelectContent({
  className,
  children,
  maxHeight = 288,
}: {
  className?: string;
  children: ReactNode;
  maxHeight?: number;
}) {
  const c = useSelect();
  const typed = useRef({ q: "", t: 0 });
  // 開いた直後: リストへフォーカスし、強調する項目を決める
  useLayoutEffect(() => {
    if (!c.open) return;
    c.listRef.current?.focus();
    const opts = enabledOptions(c.listRef.current);
    const t = c.openTarget.current;
    c.openTarget.current = "selected";
    if (opts.length === 0) return c.setHighlighted(null);
    if (typeof t === "object")
      return c.setHighlighted(
        typeaheadMatch(opts, t.query, c.value) ??
          (opts.some((o) => o.value === c.value) ? c.value : opts[0].value),
      );
    c.setHighlighted(
      t === "first"
        ? opts[0].value
        : t === "last"
          ? opts[opts.length - 1].value
          : opts.some((o) => o.value === c.value)
            ? c.value!
            : opts[0].value,
    );
    // 開いたときだけ実行する
  }, [c.open]);
  // 強調中の項目を見える位置へ
  useEffect(() => {
    if (!c.open || !c.highlighted) return;
    const el = document.getElementById(c.optionId(c.highlighted));
    el?.scrollIntoView?.({ block: "nearest" });
  }, [c.open, c.highlighted, c.optionId]);
  if (!c.open) return null;
  const move = (delta: number | "first" | "last") => {
    const opts = enabledOptions(c.listRef.current);
    if (opts.length === 0) return;
    const i = opts.findIndex((o) => o.value === c.highlighted);
    const next =
      delta === "first"
        ? 0
        : delta === "last"
          ? opts.length - 1
          : i < 0
            ? 0
            : Math.max(0, Math.min(opts.length - 1, i + delta));
    c.setHighlighted(opts[next].value);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowUp") move(-1);
    else if (e.key === "Home") move("first");
    else if (e.key === "End") move("last");
    else if (e.key === "Enter" || e.key === " ") {
      if (c.highlighted !== null) c.select(c.highlighted);
    } else if (e.key === "Escape") c.setOpen(false, true);
    else if (e.key === "Tab") {
      c.setOpen(false);
      return;
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = Date.now();
      typed.current = {
        q: (t - typed.current.t < 600 ? typed.current.q : "") + e.key,
        t,
      };
      const m = typeaheadMatch(
        enabledOptions(c.listRef.current),
        typed.current.q,
        c.highlighted,
      );
      if (m) c.setHighlighted(m);
    } else return;
    e.preventDefault();
  };
  return (
    <div
      ref={c.listRef}
      id={c.listId}
      role="listbox"
      tabIndex={-1}
      aria-activedescendant={
        c.highlighted !== null ? c.optionId(c.highlighted) : undefined
      }
      aria-labelledby={
        c.triggerRef.current?.getAttribute("aria-labelledby") ?? undefined
      }
      aria-label={c.triggerRef.current?.getAttribute("aria-label") ?? undefined}
      onKeyDown={onKeyDown}
      style={{ maxHeight }}
      className={cx(
        "absolute left-0 top-full z-50 mt-1 w-full min-w-[10rem] overflow-y-auto rounded-md border border-slate-200 bg-white p-1 text-sm shadow-lg focus:outline-none",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SelectItem({
  value,
  disabled = false,
  description,
  className,
  children,
}: {
  value: string;
  disabled?: boolean;
  description?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const c = useSelect();
  const selected = c.value === value;
  const active = c.highlighted === value;
  return (
    <div
      id={c.optionId(value)}
      role="option"
      data-value={value}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-highlighted={active || undefined}
      onMouseMove={() => !disabled && !active && c.setHighlighted(value)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => !disabled && c.select(value)}
      className={cx(
        "relative flex cursor-default select-none items-start gap-2 rounded px-2 py-1.5 pr-7",
        active && "bg-slate-100",
        disabled ? "opacity-50" : "text-slate-900",
        className,
      )}
    >
      <span className="flex min-w-0 flex-col">
        <span>{children}</span>
        {description && (
          <span className="text-xs text-slate-500">{description}</span>
        )}
      </span>
      {selected && (
        <span
          aria-hidden="true"
          className="absolute right-2 top-1.5 text-blue-600"
        >
          ✓
        </span>
      )}
    </div>
  );
}

const GroupLabelContext = createContext<string | undefined>(undefined);

export function SelectGroup({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <GroupLabelContext.Provider value={id}>
      <div role="group" aria-labelledby={id} className={className}>
        {children}
      </div>
    </GroupLabelContext.Provider>
  );
}

export function SelectLabel({
  className,
  children,
}: HTMLAttributes<HTMLDivElement>) {
  const id = useContext(GroupLabelContext);
  return (
    <div
      id={id}
      className={cx(
        "px-2 py-1.5 text-xs font-medium text-slate-500",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SelectSeparator({ className }: { className?: string }) {
  return (
    <div
      role="separator"
      className={cx("-mx-1 my-1 h-px bg-slate-200", className)}
    />
  );
}
