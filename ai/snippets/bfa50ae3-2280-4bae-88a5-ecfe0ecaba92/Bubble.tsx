/**
 * Bubble — チャットの吹き出し（本文・引用・候補・リアクション）
 *
 * 設計参考: shadcn/ui Bubble
 * - variant: default / secondary / muted / tinted / outline / ghost / destructive。align で角の向きと寄せる側が変わる
 * - 幅は中身に合わせ、最大で親の 80%（ghost は制限なし）
 * - BubbleContent は href を渡すとリンク、onClick を渡すとボタンになる（候補の提示など）
 * - BubbleReactions は押せないときは role="img" と aria-label でまとめて読み上げ、onToggle があれば aria-pressed のボタンになる
 */

import {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  createContext,
  HTMLAttributes,
  ReactNode,
  useContext,
} from "react";

export type BubbleVariant =
  | "default"
  | "secondary"
  | "muted"
  | "tinted"
  | "outline"
  | "ghost"
  | "destructive";
export type BubbleAlign = "start" | "end";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");
const BubbleContext = createContext<{
  variant: BubbleVariant;
  align: BubbleAlign;
}>({ variant: "default", align: "start" });

export const bubbleVariantClass: Record<BubbleVariant, string> = {
  default: "bg-blue-600 text-white",
  secondary: "bg-slate-100 text-slate-900",
  muted: "bg-slate-50 text-slate-600",
  tinted: "bg-blue-50 text-blue-950",
  outline: "border border-slate-200 bg-white text-slate-900",
  ghost: "bg-transparent px-0 text-slate-900",
  destructive: "bg-red-50 text-red-800 border border-red-200",
};

export interface BubbleProps extends HTMLAttributes<HTMLDivElement> {
  variant?: BubbleVariant;
  align?: BubbleAlign;
}

export function Bubble({
  variant = "default",
  align = "start",
  className,
  children,
  ...rest
}: BubbleProps) {
  return (
    <BubbleContext.Provider value={{ variant, align }}>
      <div
        data-variant={variant}
        data-align={align}
        className={cx(
          "flex flex-col",
          align === "end" ? "items-end self-end" : "items-start self-start",
          variant === "ghost" ? "max-w-full" : "max-w-[80%]",
          className,
        )}
        {...rest}
      >
        {children}
      </div>
    </BubbleContext.Provider>
  );
}

type ContentProps = { className?: string; children?: ReactNode } & (
  | ({ href: string } & Omit<
      AnchorHTMLAttributes<HTMLAnchorElement>,
      "className" | "children"
    >)
  | ({
      href?: undefined;
      onClick: ButtonHTMLAttributes<HTMLButtonElement>["onClick"];
    } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">)
  | ({ href?: undefined; onClick?: undefined } & Omit<
      HTMLAttributes<HTMLDivElement>,
      "className" | "children"
    >)
);

export function BubbleContent(props: ContentProps) {
  const { variant, align } = useContext(BubbleContext);
  const shape = cx(
    "block whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-left text-sm leading-relaxed",
    variant !== "ghost" &&
      (align === "end" ? "rounded-br-md" : "rounded-bl-md"),
    bubbleVariantClass[variant],
    props.className,
  );
  const interactive =
    "transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2";
  if (props.href !== undefined) {
    const {
      className: _c,
      children,
      ...rest
    } = props as { href: string } & AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <a
        className={cx(shape, interactive, "underline-offset-2 hover:underline")}
        {...rest}
      >
        {children}
      </a>
    );
  }
  if (props.onClick !== undefined) {
    const {
      className: _c,
      children,
      ...rest
    } = props as ButtonHTMLAttributes<HTMLButtonElement>;
    return (
      <button type="button" className={cx(shape, interactive)} {...rest}>
        {children}
      </button>
    );
  }
  const {
    className: _c,
    children,
    ...rest
  } = props as HTMLAttributes<HTMLDivElement>;
  return (
    <div className={shape} {...rest}>
      {children}
    </div>
  );
}

export interface Reaction {
  emoji: string;
  /** 読み上げ用の名前（例: いいね） */
  label: string;
  count?: number;
  /** 自分が付けているか */
  active?: boolean;
}

/** リアクションの読み上げ文（「いいね 3 件、拍手 1 件」） */
export const describeReactions = (reactions: Reaction[]) =>
  reactions
    .map((r) => `${r.label}${r.count && r.count > 1 ? ` ${r.count} 件` : ""}`)
    .join("、");

export interface BubbleReactionsProps {
  reactions: Reaction[];
  /** 渡すと各リアクションが押せるボタンになる */
  onToggle?: (emoji: string) => void;
  side?: "top" | "bottom";
  align?: "start" | "end";
  className?: string;
}

export function BubbleReactions({
  reactions,
  onToggle,
  side = "bottom",
  align = "end",
  className,
}: BubbleReactionsProps) {
  if (reactions.length === 0) return null;
  const wrap = cx(
    "relative z-10 flex gap-1",
    side === "top" ? "order-first -mb-2" : "-mt-2",
    align === "end" ? "self-end mr-2" : "self-start ml-2",
    className,
  );
  const chip =
    "inline-flex items-center gap-0.5 rounded-full border border-white bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700 shadow-sm";
  if (!onToggle) {
    return (
      <div
        role="img"
        aria-label={`リアクション: ${describeReactions(reactions)}`}
        className={wrap}
      >
        {reactions.map((r) => (
          <span key={r.emoji} aria-hidden="true" className={chip}>
            {r.emoji}
            {r.count && r.count > 1 ? (
              <span className="tabular-nums">{r.count}</span>
            ) : null}
          </span>
        ))}
      </div>
    );
  }
  return (
    <div role="group" aria-label="リアクション" className={wrap}>
      {reactions.map((r) => (
        <button
          key={r.emoji}
          type="button"
          aria-pressed={!!r.active}
          aria-label={`${r.label}${r.count ? ` ${r.count} 件` : ""}`}
          onClick={() => onToggle(r.emoji)}
          className={cx(
            chip,
            "hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
            r.active && "border-blue-300 bg-blue-50 text-blue-800",
          )}
        >
          <span aria-hidden="true">{r.emoji}</span>
          {r.count ? (
            <span aria-hidden="true" className="tabular-nums">
              {r.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** 同じ人の連続した吹き出しを詰めて並べる */
export function BubbleGroup({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("flex flex-col gap-1", className)} {...rest}>
      {children}
    </div>
  );
}
