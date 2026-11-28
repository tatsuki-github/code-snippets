/**
 * Item — メディア・タイトル・説明・操作を並べる汎用の行（設定項目・ファイル・メンバーの一覧など）
 *
 * 設計参考: shadcn/ui Item
 * - variant: default / outline / muted、size: default / sm / xs
 * - href を渡すと行全体がリンクになる（ホバー・フォーカスの見た目付き）
 * - ItemGroup は role="list"。中の Item は自動で listitem になる。ItemSeparator で区切る
 * - ItemMedia の variant: default / icon / image / avatar
 * - 入力欄を並べるフォームには FormField（フォーム項目）を使う
 */

import {
  AnchorHTMLAttributes,
  createContext,
  HTMLAttributes,
  ReactNode,
  useContext,
} from "react";

export type ItemVariant = "default" | "outline" | "muted";
export type ItemSize = "default" | "sm" | "xs";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");
const InGroup = createContext(false);
const SizeContext = createContext<ItemSize>("default");

const variantClass: Record<ItemVariant, string> = {
  default: "border border-transparent",
  outline: "border border-slate-200",
  muted: "border border-transparent bg-slate-50",
};
const sizeClass: Record<ItemSize, string> = {
  default: "gap-4 p-4",
  sm: "gap-3 px-3 py-2.5",
  xs: "gap-2 px-2 py-1.5 text-sm",
};

export interface ItemProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "children"
> {
  variant?: ItemVariant;
  size?: ItemSize;
  /** 行全体をリンクにする */
  href?: string;
  linkProps?: Omit<
    AnchorHTMLAttributes<HTMLAnchorElement>,
    "href" | "className" | "children"
  >;
  children: ReactNode;
}

export function Item({
  variant = "default",
  size = "default",
  href,
  linkProps,
  className,
  children,
  ...rest
}: ItemProps) {
  const inGroup = useContext(InGroup);
  const cls = cx(
    "flex flex-wrap items-center rounded-lg text-slate-900 transition-colors",
    variantClass[variant],
    sizeClass[size],
    href &&
      "hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
    className,
  );
  const body = (
    <SizeContext.Provider value={size}>{children}</SizeContext.Provider>
  );
  if (href) {
    const link = (
      <a href={href} className={cls} {...linkProps}>
        {body}
      </a>
    );
    return inGroup ? (
      <div role="listitem" {...rest}>
        {link}
      </div>
    ) : (
      link
    );
  }
  return (
    <div
      role={inGroup ? "listitem" : undefined}
      data-variant={variant}
      data-size={size}
      className={cls}
      {...rest}
    >
      {body}
    </div>
  );
}

export function ItemGroup({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <InGroup.Provider value>
      <div role="list" className={cx("flex flex-col", className)} {...rest}>
        {children}
      </div>
    </InGroup.Provider>
  );
}

export function ItemSeparator({ className }: { className?: string }) {
  return <hr className={cx("my-0 border-slate-200", className)} />;
}

const mediaClass = {
  default: "flex shrink-0 items-center justify-center",
  icon: "flex size-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700",
  image:
    "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100 [&_img]:size-full [&_img]:object-cover",
  avatar:
    "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-sm font-medium [&_img]:size-full [&_img]:object-cover",
};

export function ItemMedia({
  variant = "default",
  className,
  children,
  ...rest
}: { variant?: keyof typeof mediaClass } & HTMLAttributes<HTMLDivElement>) {
  const size = useContext(SizeContext);
  return (
    <div
      className={cx(
        mediaClass[variant],
        size === "xs" && variant !== "default" && "size-6",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function ItemContent({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx("flex min-w-0 flex-1 flex-col gap-1", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function ItemTitle({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(
        "flex items-center gap-2 text-sm font-medium leading-snug",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function ItemDescription({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cx(
        "line-clamp-2 text-sm leading-normal text-slate-500",
        className,
      )}
      {...rest}
    >
      {children}
    </p>
  );
}

export function ItemActions({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx("flex shrink-0 items-center gap-2", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function ItemHeader({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(
        "flex basis-full items-center justify-between gap-2",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function ItemFooter({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(
        "flex basis-full items-center justify-between gap-2 text-xs text-slate-500",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
