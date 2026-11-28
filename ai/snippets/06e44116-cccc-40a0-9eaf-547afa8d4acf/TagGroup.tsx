/**
 * TagGroup — 選択・削除ができるタグの並び（絞り込み条件・選んだ項目の一覧）
 *
 * 設計参考: HeroUI TagGroup, Ant Design Tag.CheckableTag
 * - selectionMode は none／single／multiple。選択は selectedKeys（制御）か defaultSelectedKeys（非制御）
 * - onRemove を渡すと各タグに × を出し、Backspace／Delete でフォーカス中のタグを消す。消した後は隣のタグへフォーカス
 * - role="grid"＋各タグ role="row"（gridcell 内に × ボタン）。←→ と Home／End で移動、Space／Enter で選択切り替え
 * - 無効なタグ（disabled）は選択も削除もできない。タグが無いときは emptyText を出す
 */

import {
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type SelectionMode = "none" | "single" | "multiple";

export interface TagItem {
  id: string;
  label: ReactNode;
  /** 読み上げ・削除ボタン用の文字列（label が文字列でない場合） */
  textValue?: string;
  disabled?: boolean;
}

/** 選択の切り替え（single はそのタグだけ、もう一度押すと解除） */
export function toggleSelection(
  selected: ReadonlySet<string>,
  id: string,
  mode: SelectionMode,
): Set<string> {
  if (mode === "none") return new Set(selected);
  if (mode === "single") return selected.has(id) ? new Set() : new Set([id]);
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** 削除後にフォーカスを移すタグ（次、無ければ前） */
export function focusAfterRemove(
  ids: string[],
  removed: string,
): string | null {
  const i = ids.indexOf(removed);
  if (i < 0) return null;
  return ids[i + 1] ?? ids[i - 1] ?? null;
}

export interface TagGroupProps {
  label?: string;
  items: TagItem[];
  selectionMode?: SelectionMode;
  selectedKeys?: string[];
  defaultSelectedKeys?: string[];
  onSelectionChange?: (keys: string[]) => void;
  onRemove?: (ids: string[]) => void;
  emptyText?: string;
  size?: "sm" | "md";
  className?: string;
}

export function TagGroup({
  label,
  items,
  selectionMode = "none",
  selectedKeys,
  defaultSelectedKeys = [],
  onSelectionChange,
  onRemove,
  emptyText = "タグはありません",
  size = "md",
  className,
}: TagGroupProps) {
  const id = useId();
  const [innerSelected, setInnerSelected] =
    useState<string[]>(defaultSelectedKeys);
  const selected = new Set(selectedKeys ?? innerSelected);
  const [focusId, setFocusId] = useState<string | null>(null);
  const refs = useRef(new Map<string, HTMLDivElement>());
  const pendingFocus = useRef<string | null>(null);

  const ids = items.map((t) => t.id);
  const active =
    focusId && ids.includes(focusId)
      ? focusId
      : (items.find((t) => !t.disabled)?.id ?? null);

  useEffect(() => {
    if (!pendingFocus.current) return;
    refs.current.get(pendingFocus.current)?.focus();
    pendingFocus.current = null;
  });

  const textOf = (t: TagItem) =>
    t.textValue ?? (typeof t.label === "string" ? t.label : t.id);

  function toggle(t: TagItem) {
    if (t.disabled || selectionMode === "none") return;
    const next = [...toggleSelection(selected, t.id, selectionMode)];
    if (!selectedKeys) setInnerSelected(next);
    onSelectionChange?.(next);
  }

  function remove(t: TagItem) {
    if (t.disabled || !onRemove) return;
    const next = focusAfterRemove(ids, t.id);
    pendingFocus.current = next;
    setFocusId(next);
    onRemove([t.id]);
  }

  function focusTo(nextId: string | undefined) {
    if (!nextId) return;
    setFocusId(nextId);
    refs.current.get(nextId)?.focus();
  }

  function onKeyDown(e: KeyboardEvent, t: TagItem, i: number) {
    if (e.key === "ArrowRight") focusTo(ids[i + 1]);
    else if (e.key === "ArrowLeft") focusTo(ids[i - 1]);
    else if (e.key === "Home") focusTo(ids[0]);
    else if (e.key === "End") focusTo(ids[ids.length - 1]);
    else if (e.key === " " || e.key === "Enter") toggle(t);
    else if (e.key === "Backspace" || e.key === "Delete") remove(t);
    else return;
    e.preventDefault();
  }

  const pad = size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm";

  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      {label && (
        <span id={`${id}-label`} className="text-sm font-medium text-slate-800">
          {label}
        </span>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{emptyText}</p>
      ) : (
        <div
          role="grid"
          aria-labelledby={label ? `${id}-label` : undefined}
          aria-multiselectable={selectionMode === "multiple" || undefined}
          className="flex flex-wrap gap-1.5"
        >
          {items.map((t, i) => {
            const isSel = selected.has(t.id);
            const selectable = selectionMode !== "none";
            return (
              <div
                key={t.id}
                ref={(el) => {
                  if (el) refs.current.set(t.id, el);
                  else refs.current.delete(t.id);
                }}
                role="row"
                tabIndex={t.id === active ? 0 : -1}
                aria-selected={selectable ? isSel : undefined}
                aria-disabled={t.disabled || undefined}
                aria-label={textOf(t)}
                onKeyDown={(e) => onKeyDown(e, t, i)}
                onFocus={() => setFocusId(t.id)}
                onClick={() => toggle(t)}
                className={cx(
                  "inline-flex items-center gap-1 rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 motion-reduce:transition-none",
                  pad,
                  isSel
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700",
                  selectable &&
                    !t.disabled &&
                    !isSel &&
                    "cursor-pointer hover:border-blue-300 hover:bg-blue-50",
                  t.disabled && "cursor-not-allowed opacity-50",
                )}
              >
                <span
                  role="gridcell"
                  className="inline-flex items-center gap-1"
                >
                  {selectable && isSel && (
                    <svg
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      className="size-3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                    >
                      <path d="M3 8.5l3 3 7-7" />
                    </svg>
                  )}
                  {t.label}
                </span>
                {onRemove && (
                  <span role="gridcell">
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={`${textOf(t)}を削除`}
                      disabled={t.disabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(t);
                      }}
                      className={cx(
                        "-mr-1 inline-flex size-4 items-center justify-center rounded-full",
                        isSel
                          ? "hover:bg-blue-500"
                          : "text-slate-400 hover:bg-slate-200 hover:text-slate-700",
                      )}
                    >
                      <svg
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                        className="size-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M4 4l8 8M12 4l-8 8" />
                      </svg>
                    </button>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
