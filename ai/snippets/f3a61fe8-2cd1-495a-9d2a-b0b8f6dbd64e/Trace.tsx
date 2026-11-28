/**
 * Trace — AI エージェントの手順の一覧（考えた内容・ツールの呼び出し・参照元・計画）
 *
 * 設計参考: shadcn/ui Trace
 * - TraceLine の status: running（実行中）/ error / pending（待機中）。省略は完了
 * - アイコンは飾り（aria-hidden）で、読み上げはタイトル。状態は色に加えて文字でも伝える（既定で読み上げ専用の状態名を付ける）
 * - TraceCollapsible で詳細を折りたたむ。トリガーは aria-expanded のボタン。keepMounted で閉じても中身を残す
 * - TraceLine 単体はただの行（フォーカスしない）
 */

import {
  ButtonHTMLAttributes,
  createContext,
  HTMLAttributes,
  ReactNode,
  useCallback,
  useContext,
  useId,
  useState,
} from "react";

export type TraceStatus = "running" | "error" | "pending" | "done";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");
const StatusContext = createContext<TraceStatus>("done");

export const traceStatusLabel: Record<TraceStatus, string> = {
  running: "実行中",
  error: "エラー",
  pending: "待機中",
  done: "完了",
};

export function Trace({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("flex flex-col gap-0.5 text-sm", className)} {...rest}>
      {children}
    </div>
  );
}

export interface TraceLineProps extends HTMLAttributes<HTMLSpanElement> {
  status?: TraceStatus;
  /** 読み上げ専用の状態名を付けるか（タイトルに状態を書いているなら false） */
  srStatus?: boolean;
}

export function TraceLine({
  status = "done",
  srStatus = true,
  className,
  children,
  ...rest
}: TraceLineProps) {
  return (
    <StatusContext.Provider value={status}>
      <span
        data-status={status}
        className={cx(
          "flex min-w-0 items-start gap-2 rounded-md px-1.5 py-1",
          status === "pending" && "text-slate-400",
          className,
        )}
        {...rest}
      >
        {children}
        {srStatus && status !== "done" && (
          <span className="sr-only">（{traceStatusLabel[status]}）</span>
        )}
      </span>
    </StatusContext.Provider>
  );
}

function DefaultIcon({ status }: { status: TraceStatus }) {
  if (status === "running")
    return (
      <span className="size-3 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
    );
  if (status === "error") return <span className="text-red-600">✕</span>;
  if (status === "pending")
    return <span className="size-2.5 rounded-full border border-slate-300" />;
  return <span className="text-emerald-600">✓</span>;
}

/** 飾りのアイコン。children を省くと状態に応じた既定のアイコン */
export function TraceIcon({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const status = useContext(StatusContext);
  return (
    <span
      aria-hidden="true"
      className={cx(
        "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center text-xs",
        className,
      )}
    >
      {children ?? <DefaultIcon status={status} />}
    </span>
  );
}

export function TraceTitle({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLSpanElement>) {
  const status = useContext(StatusContext);
  return (
    <span
      className={cx(
        "min-w-0 font-medium",
        status === "error"
          ? "text-red-700"
          : status === "pending"
            ? "text-slate-400"
            : "text-slate-800",
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

export function TraceDescription({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cx("min-w-0 truncate text-slate-500", className)}
      {...rest}
    >
      {children}
    </span>
  );
}

type CollapsibleCtx = {
  open: boolean;
  setOpen: (v: boolean) => void;
  contentId: string;
};
const CollapsibleContext = createContext<CollapsibleCtx | null>(null);
const useCollapsible = () => {
  const c = useContext(CollapsibleContext);
  if (!c)
    throw new Error(
      "TraceCollapsibleTrigger / TraceCollapsibleContent は TraceCollapsible の中に置く",
    );
  return c;
};

export interface TraceCollapsibleProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}

export function TraceCollapsible({
  open,
  defaultOpen = false,
  onOpenChange,
  className,
  children,
}: TraceCollapsibleProps) {
  const [inner, setInner] = useState(defaultOpen);
  const isOpen = open ?? inner;
  const contentId = useId();
  const setOpen = useCallback(
    (v: boolean) => {
      if (open === undefined) setInner(v);
      onOpenChange?.(v);
    },
    [open, onOpenChange],
  );
  return (
    <CollapsibleContext.Provider value={{ open: isOpen, setOpen, contentId }}>
      <div data-state={isOpen ? "open" : "closed"} className={className}>
        {children}
      </div>
    </CollapsibleContext.Provider>
  );
}

/** 行（TraceLine）を包んで、詳細を開閉するボタンにする */
export function TraceCollapsibleTrigger({
  className,
  children,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
  const { open, setOpen, contentId } = useCollapsible();
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={contentId}
      onClick={() => setOpen(!open)}
      className={cx(
        "group flex w-full items-start rounded-md text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        className,
      )}
      {...rest}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <span
        aria-hidden="true"
        className={cx(
          "mr-1.5 mt-1 text-xs text-slate-400 transition-transform",
          open && "rotate-90",
        )}
      >
        ›
      </span>
    </button>
  );
}

export function TraceCollapsibleContent({
  keepMounted = false,
  className,
  children,
  ...rest
}: { keepMounted?: boolean } & HTMLAttributes<HTMLDivElement>) {
  const { open, contentId } = useCollapsible();
  if (!open && !keepMounted) return null;
  return (
    <div
      id={contentId}
      hidden={!open}
      className={cx(
        "ml-3.5 border-l border-slate-200 pl-3 text-slate-600",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
