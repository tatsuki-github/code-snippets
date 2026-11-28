/**
 * ChoiceCard — カード型の選択肢（CheckboxCard: 複数選択 / RadioCardGroup: 単一選択）
 *
 * 設計参考: Chakra UI Checkbox Card / Radio Card, HeroUI Checkbox / Radio（カスタムスタイル例）
 * - カード全体が押せる。ラベル・説明・アイコン・価格（右上の補足）を 1 枚に収める
 * - CheckboxCard は本物の input[type=checkbox] を視覚的に隠して使う（Space・フォーム送信・label がそのまま効く）
 * - RadioCardGroup は role="radiogroup" + role="radio"。矢印キーで移動と同時に選択し、無効な項目は飛ばす（roving tabindex）
 * - name を渡すと hidden input で選択値をフォーム送信できる。選択中は枠と右上のチェック印で示す（色だけに頼らない）
 */

import {
  ChangeEvent,
  KeyboardEvent,
  ReactNode,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 配列に value があれば外し、無ければ足す（複数選択カードの値更新） */
export function toggleValue(values: string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((v) => v !== value)
    : [...values, value];
}

/** 無効な項目を飛ばして delta 方向の次の位置を返す（端で折り返す）。全て無効なら -1 */
export function nextEnabledIndex(
  disabled: boolean[],
  from: number,
  delta: number,
): number {
  const n = disabled.length;
  if (n === 0) return -1;
  for (let step = 1; step <= n; step++) {
    const i = (((from + delta * step) % n) + n) % n;
    if (!disabled[i]) return i;
  }
  return -1;
}

function CheckMark({ checked, round }: { checked: boolean; round?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-5 shrink-0 items-center justify-center border transition-colors motion-reduce:transition-none",
        round ? "rounded-full" : "rounded",
        checked
          ? "border-blue-600 bg-blue-600 text-white"
          : "border-slate-300 bg-white",
      )}
    >
      {checked &&
        (round ? (
          <span className="size-2 rounded-full bg-white" />
        ) : (
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none">
            <path
              d="M3.5 8.5l3 3 6-7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ))}
    </span>
  );
}

function CardBody({
  label,
  description,
  icon,
  addon,
  labelId,
  descId,
}: {
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  addon?: ReactNode;
  labelId: string;
  descId: string;
}) {
  return (
    <span className="flex min-w-0 flex-1 items-start gap-3">
      {icon && (
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-lg text-slate-700"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span id={labelId} className="text-sm font-semibold text-slate-900">
            {label}
          </span>
          {addon && (
            <span className="shrink-0 text-sm font-medium text-slate-700">
              {addon}
            </span>
          )}
        </span>
        {description && (
          <span id={descId} className="mt-0.5 block text-xs text-slate-500">
            {description}
          </span>
        )}
      </span>
    </span>
  );
}

const cardClass = (checked: boolean, disabled?: boolean) =>
  cx(
    "relative flex w-full items-start gap-3 rounded-xl border bg-white p-4 text-left transition-colors motion-reduce:transition-none",
    checked
      ? "border-blue-600 ring-1 ring-blue-600"
      : "border-slate-200 hover:border-slate-300",
    disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
  );

export interface CheckboxCardProps {
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  /** 右上に出す補足（価格など） */
  addon?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  value?: string;
  className?: string;
}

export function CheckboxCard({
  label,
  description,
  icon,
  addon,
  checked,
  defaultChecked = false,
  onCheckedChange,
  disabled,
  name,
  value,
  className,
}: CheckboxCardProps) {
  const id = useId();
  const [inner, setInner] = useState(defaultChecked);
  const isChecked = checked ?? inner;
  const labelId = `${id}-label`;
  const descId = `${id}-desc`;

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    if (checked === undefined) setInner(e.target.checked);
    onCheckedChange?.(e.target.checked);
  }

  return (
    <label
      data-state={isChecked ? "checked" : "unchecked"}
      className={cx(
        cardClass(isChecked, disabled),
        "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-500",
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={isChecked}
        onChange={onChange}
        disabled={disabled}
        name={name}
        value={value}
        aria-labelledby={labelId}
        aria-describedby={description ? descId : undefined}
      />
      <CardBody
        label={label}
        description={description}
        icon={icon}
        addon={addon}
        labelId={labelId}
        descId={descId}
      />
      <CheckMark checked={isChecked} />
    </label>
  );
}

export interface RadioCardOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  addon?: ReactNode;
  disabled?: boolean;
}

export interface RadioCardGroupProps {
  options: RadioCardOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  "aria-label"?: string;
  /** 1 行に並べる数（狭い画面では 1 列になる） */
  columns?: 1 | 2 | 3 | 4;
  className?: string;
}

const colClass = {
  1: "",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
} as const;

export function RadioCardGroup({
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  "aria-label": ariaLabel,
  columns = 1,
  className,
}: RadioCardGroupProps) {
  const id = useId();
  const [inner, setInner] = useState(defaultValue);
  const selected = value ?? inner;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const disabled = options.map((o) => !!o.disabled);
  const selectedIndex = options.findIndex((o) => o.value === selected);
  // 選択が無いときは最初の有効な項目に Tab が止まる
  const tabStop =
    selectedIndex >= 0 && !disabled[selectedIndex]
      ? selectedIndex
      : nextEnabledIndex(disabled, -1, 1);

  function choose(i: number) {
    const opt = options[i];
    if (!opt || opt.disabled) return;
    if (value === undefined) setInner(opt.value);
    onValueChange?.(opt.value);
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown")
      next = nextEnabledIndex(disabled, i, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = nextEnabledIndex(disabled, i, -1);
    else if (e.key === "Home") next = nextEnabledIndex(disabled, -1, 1);
    else if (e.key === "End")
      next = nextEnabledIndex(disabled, options.length, -1);
    else return;
    e.preventDefault();
    if (next < 0) return;
    choose(next);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cx("grid grid-cols-1 gap-3", colClass[columns], className)}
    >
      {options.map((o, i) => {
        const checked = o.value === selected;
        const labelId = `${id}-${i}-label`;
        const descId = `${id}-${i}-desc`;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-labelledby={labelId}
            aria-describedby={o.description ? descId : undefined}
            aria-disabled={o.disabled || undefined}
            tabIndex={i === tabStop ? 0 : -1}
            data-state={checked ? "checked" : "unchecked"}
            onClick={() => choose(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cx(
              cardClass(checked, o.disabled),
              "focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500",
            )}
          >
            <CardBody
              label={o.label}
              description={o.description}
              icon={o.icon}
              addon={o.addon}
              labelId={labelId}
              descId={descId}
            />
            <CheckMark checked={checked} round />
          </button>
        );
      })}
      {name && <input type="hidden" name={name} value={selected ?? ""} />}
    </div>
  );
}
