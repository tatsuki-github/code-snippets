/**
 * IconButton / CloseButton / UnstyledButton — アイコンだけのボタン、×（閉じる）ボタン、見た目を持たない土台のボタン
 *
 * 設計参考: Mantine ActionIcon・CloseButton・UnstyledButton, HeroUI CloseButton, Chakra UI IconButton, Material UI IconButton・ButtonBase
 * - IconButton は文字がないので aria-label を必須にする（型で強制）。中のアイコンは aria-hidden にする
 * - variant（filled / light / outline / subtle / transparent）× color × size（xs〜xl）の組み合わせ。loading 中は aria-busy で押せない
 * - CloseButton は × アイコン入りの IconButton（既定の名前は「閉じる」）
 * - UnstyledButton は余白・枠・背景を消した button（type="button" 既定）。as で div などにすると role と Enter / Space を補う
 */

import {
  ButtonHTMLAttributes,
  cloneElement,
  ElementType,
  HTMLAttributes,
  isValidElement,
  KeyboardEvent,
  ReactElement,
  ReactNode,
} from "react";

export type IconButtonVariant =
  "filled" | "light" | "outline" | "subtle" | "transparent";
export type IconButtonColor = "indigo" | "gray" | "red" | "green" | "amber";
export type IconButtonSize = "xs" | "sm" | "md" | "lg" | "xl";

const VARIANTS: Record<IconButtonVariant, Record<IconButtonColor, string>> = {
  filled: {
    indigo: "bg-indigo-600 text-white hover:bg-indigo-700",
    gray: "bg-slate-700 text-white hover:bg-slate-800",
    red: "bg-red-600 text-white hover:bg-red-700",
    green: "bg-emerald-600 text-white hover:bg-emerald-700",
    amber: "bg-amber-500 text-white hover:bg-amber-600",
  },
  light: {
    indigo: "bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
    gray: "bg-slate-100 text-slate-700 hover:bg-slate-200",
    red: "bg-red-50 text-red-700 hover:bg-red-100",
    green: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
    amber: "bg-amber-50 text-amber-700 hover:bg-amber-100",
  },
  outline: {
    indigo: "border border-indigo-300 text-indigo-700 hover:bg-indigo-50",
    gray: "border border-slate-300 text-slate-700 hover:bg-slate-50",
    red: "border border-red-300 text-red-700 hover:bg-red-50",
    green: "border border-emerald-300 text-emerald-700 hover:bg-emerald-50",
    amber: "border border-amber-300 text-amber-700 hover:bg-amber-50",
  },
  subtle: {
    indigo: "text-indigo-700 hover:bg-indigo-50",
    gray: "text-slate-600 hover:bg-slate-100",
    red: "text-red-700 hover:bg-red-50",
    green: "text-emerald-700 hover:bg-emerald-50",
    amber: "text-amber-700 hover:bg-amber-50",
  },
  transparent: {
    indigo: "text-indigo-700 hover:text-indigo-900",
    gray: "text-slate-500 hover:text-slate-900",
    red: "text-red-600 hover:text-red-800",
    green: "text-emerald-600 hover:text-emerald-800",
    amber: "text-amber-600 hover:text-amber-800",
  },
};
const SIZES: Record<IconButtonSize, string> = {
  xs: "size-6 [&_svg]:size-3.5",
  sm: "size-7 [&_svg]:size-4",
  md: "size-9 [&_svg]:size-5",
  lg: "size-11 [&_svg]:size-6",
  xl: "size-14 [&_svg]:size-7",
};
const RADIUS = {
  sm: "rounded",
  md: "rounded-md",
  lg: "rounded-lg",
  full: "rounded-full",
} as const;

/** variant / color / size からクラスを作る */
export function iconButtonClasses(
  variant: IconButtonVariant = "subtle",
  color: IconButtonColor = "gray",
  size: IconButtonSize = "md",
  radius: keyof typeof RADIUS = "md",
) {
  return [
    "inline-flex shrink-0 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
    VARIANTS[variant][color],
    SIZES[size],
    RADIUS[radius],
  ].join(" ");
}

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label"
> {
  /** 読み上げ名（必須） */
  "aria-label": string;
  variant?: IconButtonVariant;
  color?: IconButtonColor;
  size?: IconButtonSize;
  radius?: keyof typeof RADIUS;
  loading?: boolean;
  children?: ReactNode;
}

const hideIcon = (node: ReactNode) =>
  isValidElement(node)
    ? cloneElement(node as ReactElement<Record<string, unknown>>, {
        "aria-hidden": true,
        focusable: "false",
      })
    : node;

export function IconButton({
  variant,
  color,
  size,
  radius,
  loading = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${iconButtonClasses(variant, color, size, radius)} ${className}`}
      {...rest}
    >
      {loading ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          className="animate-spin motion-reduce:animate-none"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="3"
          />
          <path
            d="M21 12a9 9 0 0 0-9-9"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        hideIcon(children)
      )}
    </button>
  );
}

export interface CloseButtonProps extends Omit<IconButtonProps, "aria-label"> {
  "aria-label"?: string;
}

export function CloseButton({
  "aria-label": label = "閉じる",
  variant = "subtle",
  ...rest
}: CloseButtonProps) {
  return (
    <IconButton aria-label={label} variant={variant} {...rest}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </IconButton>
  );
}

export interface UnstyledButtonProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  href?: string;
}

/** button 以外の要素で Enter / Space を押したときにクリックとみなす */
export function activateOnKey(e: KeyboardEvent<HTMLElement>) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    e.currentTarget.click();
  }
}

export function UnstyledButton({
  as: Tag = "button",
  disabled = false,
  type = "button",
  className = "",
  onKeyDown,
  onClick,
  ...rest
}: UnstyledButtonProps) {
  const native = Tag === "button";
  const reset =
    "m-0 cursor-pointer appearance-none border-0 bg-transparent p-0 text-left text-inherit [font:inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400";
  if (native)
    return (
      <button
        type={type}
        disabled={disabled}
        className={`${reset} disabled:cursor-not-allowed ${className}`}
        onClick={onClick}
        onKeyDown={onKeyDown}
        {...rest}
      />
    );
  return (
    <Tag
      role={Tag === "a" && rest.href ? undefined : "button"}
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      className={`${reset} ${disabled ? "cursor-not-allowed opacity-60" : ""} ${className}`}
      onClick={disabled ? undefined : onClick}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
        onKeyDown?.(e);
        if (
          !disabled &&
          !e.defaultPrevented &&
          !(Tag === "a" && rest.href && e.key === "Enter")
        )
          activateOnKey(e);
      }}
      {...rest}
    />
  );
}
