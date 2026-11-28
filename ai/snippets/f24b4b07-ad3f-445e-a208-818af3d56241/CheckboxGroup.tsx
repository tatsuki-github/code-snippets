/**
 * CheckboxGroup — 「すべて選択」（一部だけ選ぶと不確定 ―）の親チェック付きのチェックボックス群
 *
 * 設計参考: Base UI CheckboxGroup, HeroUI CheckboxGroup, Chakra UI Checkbox（group / indeterminate）
 * - 値は選んだ value の配列（制御・非制御どちらでも使える）。並びは options の順にそろえる
 * - 親は「全部 → チェック」「一部 → 不確定（indeterminate / mixed）」「なし → 空」。押すと全選択 ⇔ 全解除
 * - 無効（disabled）の子は親の一括操作で変えない（選択済みのまま・未選択のまま残す）
 * - role="group" と見出しの aria-labelledby、親の aria-controls で子との関係を読み上げに伝える
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

export interface CheckboxOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export type ParentState = "checked" | "unchecked" | "mixed";

/** 親チェックの状態（無効な子は数えない。無効しかなければ全体で判定） */
export function parentState(
  selected: string[],
  options: CheckboxOption[],
): ParentState {
  const pool = options.some((o) => !o.disabled)
    ? options.filter((o) => !o.disabled)
    : options;
  const count = pool.filter((o) => selected.includes(o.value)).length;
  if (count === 0) return "unchecked";
  return count === pool.length ? "checked" : "mixed";
}

/** 親を押したときの次の選択（全選択 ⇔ 全解除。無効な子はそのまま） */
export function toggleAll(
  selected: string[],
  options: CheckboxOption[],
): string[] {
  const enabled = options.filter((o) => !o.disabled).map((o) => o.value);
  const allOn = enabled.every((v) => selected.includes(v));
  const next = allOn
    ? selected.filter((v) => !enabled.includes(v))
    : [...new Set([...selected, ...enabled])];
  return orderBy(next, options);
}

/** 1 つを切り替える（options の順にそろえる） */
export function toggleOne(
  selected: string[],
  value: string,
  options: CheckboxOption[],
): string[] {
  const next = selected.includes(value)
    ? selected.filter((v) => v !== value)
    : [...selected, value];
  return orderBy(next, options);
}

const orderBy = (values: string[], options: CheckboxOption[]) => {
  const index = new Map(options.map((o, i) => [o.value, i]));
  return [...values].sort(
    (a, b) => (index.get(a) ?? 1e9) - (index.get(b) ?? 1e9),
  );
};

export interface CheckboxGroupProps {
  label: ReactNode;
  options: CheckboxOption[];
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[]) => void;
  /** 親の「すべて選択」を出す */
  withSelectAll?: boolean;
  selectAllLabel?: ReactNode;
  name?: string;
  orientation?: "vertical" | "horizontal";
  description?: ReactNode;
  className?: string;
}

const box =
  "mt-0.5 size-4 shrink-0 rounded border-slate-300 accent-indigo-600 disabled:cursor-not-allowed";

export function CheckboxGroup({
  label,
  options,
  value,
  defaultValue = [],
  onChange,
  withSelectAll = true,
  selectAllLabel = "すべて選択",
  name,
  orientation = "vertical",
  description,
  className = "",
}: CheckboxGroupProps) {
  const id = useId();
  const [inner, setInner] = useState(defaultValue);
  const selected = value ?? inner;
  const state = parentState(selected, options);
  const parentRef = useRef<HTMLInputElement>(null);
  const allDisabled = options.every((o) => o.disabled);

  useEffect(() => {
    if (parentRef.current) parentRef.current.indeterminate = state === "mixed";
  }, [state]);

  const commit = (next: string[]) => {
    if (value === undefined) setInner(next);
    onChange?.(next);
  };
  const childId = (i: number) => `${id}-opt-${i}`;

  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={description ? `${id}-desc` : undefined}
      className={`space-y-2 text-sm text-slate-800 ${className}`}
    >
      <div>
        <div id={`${id}-label`} className="font-medium">
          {label}
        </div>
        {description && (
          <div id={`${id}-desc`} className="text-xs text-slate-500">
            {description}
          </div>
        )}
      </div>
      {withSelectAll && (
        <label className="flex cursor-pointer items-start gap-2 border-b border-slate-200 pb-2 font-medium">
          <input
            ref={parentRef}
            type="checkbox"
            className={box}
            checked={state === "checked"}
            disabled={allDisabled}
            aria-controls={options.map((_, i) => childId(i)).join(" ")}
            onChange={() => commit(toggleAll(selected, options))}
          />
          <span>{selectAllLabel}</span>
          <span className="ml-auto text-xs font-normal text-slate-500">
            {selected.length} / {options.length}
          </span>
        </label>
      )}
      <div
        className={
          orientation === "horizontal"
            ? "flex flex-wrap gap-x-5 gap-y-2"
            : "flex flex-col gap-2"
        }
      >
        {options.map((o, i) => (
          <label
            key={o.value}
            className={`flex items-start gap-2 ${withSelectAll && orientation === "vertical" ? "pl-6" : ""} ${o.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
          >
            <input
              id={childId(i)}
              type="checkbox"
              name={name}
              value={o.value}
              className={box}
              checked={selected.includes(o.value)}
              disabled={o.disabled}
              aria-describedby={
                o.description ? `${childId(i)}-desc` : undefined
              }
              onChange={() => commit(toggleOne(selected, o.value, options))}
            />
            <span>
              <span>{o.label}</span>
              {o.description && (
                <span
                  id={`${childId(i)}-desc`}
                  className="block text-xs text-slate-500"
                >
                  {o.description}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
