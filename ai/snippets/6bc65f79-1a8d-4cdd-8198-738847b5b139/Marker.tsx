/**
 * Marker — 会話の中の状態表示・お知らせ・見出し付きの区切り
 *
 * 設計参考: shadcn/ui Marker
 * - variant: default（小さな注記）/ border（枠付きの行）/ separator（左右に線を引いた日付の区切りなど）
 * - 処理中の文言は role="status" を付けると読み上げられる。shimmer で文字を点滅させる
 * - 見出し付きの区切りに role="separator" は付けない（中の文字が読み上げられなくなるため）
 * - href を渡すとリンク、onClick を渡すとボタンになる
 */

import {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  HTMLAttributes,
  ReactNode,
} from "react";

export type MarkerVariant = "default" | "border" | "separator";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const variantClass: Record<MarkerVariant, string> = {
  default: "inline-flex items-center gap-1.5 text-xs text-slate-500",
  border:
    "flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700",
  separator:
    "flex w-full items-center gap-3 text-xs text-slate-500 before:h-px before:flex-1 before:bg-slate-200 before:content-[''] after:h-px after:flex-1 after:bg-slate-200 after:content-['']",
};

type Base = {
  variant?: MarkerVariant;
  className?: string;
  children?: ReactNode;
};
export type MarkerProps = Base &
  (
    | ({ href: string } & Omit<
        AnchorHTMLAttributes<HTMLAnchorElement>,
        "className" | "children"
      >)
    | ({
        href?: undefined;
        onClick: ButtonHTMLAttributes<HTMLButtonElement>["onClick"];
      } & Omit<
        ButtonHTMLAttributes<HTMLButtonElement>,
        "className" | "children"
      >)
    | ({ href?: undefined; onClick?: undefined } & Omit<
        HTMLAttributes<HTMLDivElement>,
        "className" | "children"
      >)
  );

export function Marker(props: MarkerProps) {
  const { variant = "default", className, children } = props;
  const cls = cx(variantClass[variant], className);
  const interactive =
    "hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded";
  if (props.href !== undefined) {
    const {
      variant: _v,
      className: _c,
      children: _ch,
      ...rest
    } = props as Base & AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <a
        data-variant={variant}
        className={cx(cls, interactive, "underline-offset-2 hover:underline")}
        {...rest}
      >
        {children}
      </a>
    );
  }
  if (props.onClick !== undefined) {
    const {
      variant: _v,
      className: _c,
      children: _ch,
      ...rest
    } = props as Base & ButtonHTMLAttributes<HTMLButtonElement>;
    return (
      <button
        type="button"
        data-variant={variant}
        className={cx(cls, interactive, "text-left")}
        {...rest}
      >
        {children}
      </button>
    );
  }
  const {
    variant: _v,
    className: _c,
    children: _ch,
    ...rest
  } = props as Base & HTMLAttributes<HTMLDivElement>;
  return (
    <div data-variant={variant} className={cls} {...rest}>
      {children}
    </div>
  );
}

/** 飾りのアイコン（読み上げない） */
export function MarkerIcon({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-flex size-4 shrink-0 items-center justify-center",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function MarkerContent({
  shimmer = false,
  className,
  children,
  ...rest
}: { shimmer?: boolean } & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cx("min-w-0", shimmer && "animate-pulse", className)}
      {...rest}
    >
      {children}
    </span>
  );
}
