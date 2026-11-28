/**
 * Attachment — 添付ファイル・画像のカード（サムネイル・名前・状態・操作）
 *
 * 設計参考: shadcn/ui Attachment
 * - state: idle / uploading / processing / error / done。送信中・処理中は名前が点滅し aria-busy、error は赤枠
 * - progress（0〜100）を渡すと送信中に進み具合のバーを出す（role="progressbar"）
 * - size（default / sm / xs）と orientation（horizontal / vertical）。AttachmentGroup は横スクロールで 1 枚ずつ吸着
 * - AttachmentTrigger はカード全体を押せるボタンにする（プレビューを開くなど）。AttachmentAction はその上でも個別に押せる
 * - 失敗の理由は色だけで伝えず AttachmentDescription に文で書く
 */

import {
  ButtonHTMLAttributes,
  createContext,
  HTMLAttributes,
  ReactNode,
  useContext,
  useState,
} from "react";

export type AttachmentState =
  "idle" | "uploading" | "processing" | "error" | "done";
export type AttachmentSize = "default" | "sm" | "xs";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");
type Ctx = {
  state: AttachmentState;
  size: AttachmentSize;
  orientation: "horizontal" | "vertical";
};
const AttachmentContext = createContext<Ctx>({
  state: "done",
  size: "default",
  orientation: "horizontal",
});

/** バイト数を読みやすく（1536 → "1.5 KB"） */
export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${i === 0 ? v : v < 10 ? v.toFixed(1).replace(/\.0$/, "") : Math.round(v)} ${units[i]}`;
}

/** ファイル名から表示用の種類（拡張子の大文字。なければ FILE） */
export function fileKind(name: string) {
  const m = /\.([a-z0-9]{1,5})$/i.exec(name.trim());
  return m ? m[1].toUpperCase() : "FILE";
}

const sizeClass: Record<AttachmentSize, string> = {
  default: "gap-3 p-2.5 text-sm",
  sm: "gap-2 p-2 text-sm",
  xs: "gap-1.5 p-1.5 text-xs",
};
const mediaSize: Record<AttachmentSize, string> = {
  default: "size-10",
  sm: "size-8",
  xs: "size-6",
};

export interface AttachmentProps extends HTMLAttributes<HTMLDivElement> {
  state?: AttachmentState;
  size?: AttachmentSize;
  orientation?: "horizontal" | "vertical";
  /** 送信中の進み具合（0〜100） */
  progress?: number;
}

export function Attachment({
  state = "done",
  size = "default",
  orientation = "horizontal",
  progress,
  className,
  children,
  ...rest
}: AttachmentProps) {
  const busy = state === "uploading" || state === "processing";
  const pct =
    progress === undefined
      ? undefined
      : Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <AttachmentContext.Provider value={{ state, size, orientation }}>
      <div
        data-state={state}
        aria-busy={busy || undefined}
        className={cx(
          "relative flex overflow-hidden rounded-lg border bg-white",
          orientation === "vertical"
            ? "w-36 flex-col"
            : "max-w-xs items-center",
          sizeClass[size],
          state === "error" ? "border-red-300 bg-red-50" : "border-slate-200",
          className,
        )}
        {...rest}
      >
        {children}
        {state === "uploading" && pct !== undefined && (
          <div
            role="progressbar"
            aria-label="送信の進み具合"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-100"
          >
            <div
              className="h-full bg-blue-600 transition-[width]"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </div>
    </AttachmentContext.Provider>
  );
}

export interface AttachmentMediaProps {
  variant?: "icon" | "image";
  /** variant="image" のときの画像 */
  src?: string;
  alt?: string;
  /** variant="icon" の中身。既定はファイル名の拡張子（name を渡す） */
  children?: ReactNode;
  name?: string;
  className?: string;
}

export function AttachmentMedia({
  variant = "icon",
  src,
  alt = "",
  children,
  name,
  className,
}: AttachmentMediaProps) {
  const { size, orientation, state } = useContext(AttachmentContext);
  const [failed, setFailed] = useState(false);
  const box = cx(
    "flex shrink-0 items-center justify-center overflow-hidden rounded-md",
    orientation === "vertical" ? "aspect-video w-full" : mediaSize[size],
    className,
  );
  if (variant === "image" && src && !failed) {
    return (
      <span className={cx(box, "bg-slate-100")}>
        <img
          src={src}
          alt={alt}
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cx(
        box,
        state === "error"
          ? "bg-red-100 text-red-700"
          : "bg-slate-100 text-slate-600",
        "text-[10px] font-semibold tracking-wide",
      )}
    >
      {children ?? fileKind(name ?? "")}
    </span>
  );
}

export function AttachmentContent({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("flex min-w-0 flex-1 flex-col", className)} {...rest}>
      {children}
    </div>
  );
}

export function AttachmentTitle({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLSpanElement>) {
  const { state } = useContext(AttachmentContext);
  const busy = state === "uploading" || state === "processing";
  return (
    <span
      className={cx(
        "truncate font-medium",
        state === "error" ? "text-red-800" : "text-slate-900",
        busy && "animate-pulse",
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

export function AttachmentDescription({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLSpanElement>) {
  const { state } = useContext(AttachmentContext);
  return (
    <span
      className={cx(
        "truncate text-xs",
        state === "error" ? "text-red-700" : "text-slate-500",
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

export function AttachmentActions({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const { orientation } = useContext(AttachmentContext);
  return (
    // カード全体のボタン（AttachmentTrigger）より手前に置き、個別に押せるようにする
    <div
      className={cx(
        "relative z-10 flex shrink-0 items-center gap-0.5",
        orientation === "vertical" &&
          "absolute right-1 top-1 rounded-md bg-white/90",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function AttachmentAction({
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
        "inline-flex size-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/** カード全体を押せるボタンにする。label にはファイル名と操作を含める（「見積書.pdf を開く」） */
export function AttachmentTrigger({
  label,
  className,
  ...rest
}: { label: string } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
>) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cx(
        "absolute inset-0 rounded-lg hover:bg-slate-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500",
        className,
      )}
      {...rest}
    />
  );
}

/** 添付を横に並べる。はみ出した分は横スクロールで、1 枚ずつ吸着する */
export function AttachmentGroup({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="list"
      className={cx(
        "flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 [&>*]:shrink-0 [&>*]:snap-start",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function AttachmentGroupItem({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div role="listitem" className={className} {...rest}>
      {children}
    </div>
  );
}
