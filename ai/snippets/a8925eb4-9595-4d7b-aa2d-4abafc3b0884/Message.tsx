/**
 * Message — 会話の 1 行（アバター・左右寄せ・見出し・本文・フッター）
 *
 * 設計参考: shadcn/ui Message
 * - Message の align（start / end）で、相手の発言は左、自分の発言は右に寄せる。子の部品は useMessageAlign で向きを知る
 * - MessageGroup は同じ人の連続した発言をまとめる（2 件目以降のアバターは場所だけ取って非表示）
 * - 見た目だけの入れ物。読み上げは中身（Bubble・Marker など）に任せる。アイコンだけの操作ボタンには aria-label を付ける
 */

import {
  ButtonHTMLAttributes,
  Children,
  createContext,
  HTMLAttributes,
  isValidElement,
  ReactNode,
  useContext,
  useState,
} from "react";

export type MessageAlign = "start" | "end";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");
const AlignContext = createContext<MessageAlign>("start");
const HideAvatarContext = createContext(false);

/** 子の部品から、いまの発言が左寄せ（start）か右寄せ（end）かを知る */
export const useMessageAlign = () => useContext(AlignContext);

export interface MessageProps extends HTMLAttributes<HTMLDivElement> {
  align?: MessageAlign;
}

export function Message({
  align = "start",
  className,
  children,
  ...rest
}: MessageProps) {
  return (
    <AlignContext.Provider value={align}>
      <div
        data-align={align}
        className={cx(
          "flex w-full items-start gap-3",
          align === "end" && "flex-row-reverse",
          className,
        )}
        {...rest}
      >
        {children}
      </div>
    </AlignContext.Provider>
  );
}

/** 同じ人の連続した発言をまとめる。2 件目以降の MessageAvatar は幅だけ残して隠す */
export function MessageGroup({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const items = Children.toArray(children);
  return (
    <div className={cx("flex flex-col gap-1", className)} {...rest}>
      {items.map((child, i) =>
        i === 0 || !isValidElement(child) ? (
          child
        ) : (
          <HideAvatarContext.Provider key={child.key ?? i} value>
            {child}
          </HideAvatarContext.Provider>
        ),
      )}
    </div>
  );
}

/** 名前から頭文字を作る（「佐藤 美咲」→「佐美」、"Misaki Sato" → "MS"） */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1)
    return Array.from(parts[0]).slice(0, 2).join("").toUpperCase();
  return (
    Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]
  ).toUpperCase();
}

export interface MessageAvatarProps {
  name: string;
  src?: string;
  /** 画像がないとき・読み込めないときに出す文字。既定は name の頭文字 */
  fallback?: ReactNode;
  className?: string;
}

export function MessageAvatar({
  name,
  src,
  fallback,
  className,
}: MessageAvatarProps) {
  const hidden = useContext(HideAvatarContext);
  const [failed, setFailed] = useState(false);
  const base = cx(
    "flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-xs font-medium text-slate-700",
    className,
  );
  // 連続した発言では場所だけ取る（本文の位置をそろえるため）
  if (hidden)
    return <span aria-hidden="true" className={cx(base, "invisible")} />;
  return (
    <span className={base}>
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-label={name} role="img">
          {fallback ?? initials(name)}
        </span>
      )}
    </span>
  );
}

export function MessageContent({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const align = useMessageAlign();
  return (
    <div
      className={cx(
        "flex min-w-0 flex-1 flex-col gap-1",
        align === "end" ? "items-end" : "items-start",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function MessageHeader({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const align = useMessageAlign();
  return (
    <div
      className={cx(
        "flex items-baseline gap-2 text-xs text-slate-500",
        align === "end" && "flex-row-reverse",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function MessageFooter({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const align = useMessageAlign();
  return (
    <div
      className={cx(
        "flex items-center gap-1 text-xs text-slate-500",
        align === "end" && "flex-row-reverse",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/** フッターに置くアイコンだけの操作ボタン。読み上げ用の label は必須 */
export function MessageAction({
  label,
  children,
  className,
  ...rest
}: { label: string; children: ReactNode } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex size-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
