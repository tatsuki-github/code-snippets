/**
 * StatefulButton — 押すと「読み込み中 → 成功 / 失敗」と表示が変わる送信ボタン
 *
 * 設計参考: Aceternity UI Stateful Button
 * - onClick が Promise を返すと、解決まで読み込み中（スピナー）、解決で成功、拒否で失敗を表示し、一定時間で元に戻る
 * - 読み込み中は aria-disabled と aria-busy を付けて二重押しを無視する（disabled にしないのでフォーカスが外れない）
 * - 状態の変化は aria-live="polite" の領域で読み上げる。状態遷移は純粋関数 statefulReducer で表す
 * - アンマウント後に Promise が解決しても state を触らない。戻しタイマーも破棄時に止める
 * - prefers-reduced-motion ではスピナーの回転と幅の変化を止める
 */

import {
  ButtonHTMLAttributes,
  MouseEvent,
  ReactNode,
  useEffect,
  useReducer,
  useRef,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type StatefulStatus = "idle" | "loading" | "success" | "error";
export type StatefulEvent =
  | { type: "start" }
  | { type: "resolve" }
  | { type: "reject" }
  | { type: "reset" };

/** 状態遷移。読み込み中に start が来ても受け付けない（二重押し防止） */
export function statefulReducer(
  state: StatefulStatus,
  event: StatefulEvent,
): StatefulStatus {
  switch (event.type) {
    case "start":
      return state === "loading" ? state : "loading";
    case "resolve":
      return state === "loading" ? "success" : state;
    case "reject":
      return state === "loading" ? "error" : state;
    case "reset":
      return "idle";
  }
}

const isPromiseLike = (v: unknown): v is PromiseLike<unknown> =>
  !!v && typeof (v as { then?: unknown }).then === "function";

export interface StatefulButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onClick" | "children"
> {
  onClick?: (e: MouseEvent<HTMLButtonElement>) => unknown;
  children: ReactNode;
  loadingLabel?: ReactNode;
  successLabel?: ReactNode;
  errorLabel?: ReactNode;
  /** 成功・失敗の表示から元に戻すまでのミリ秒（0 で戻さない） */
  resetAfter?: number;
  onStatusChange?: (status: StatefulStatus) => void;
}

const Spinner = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    className="animate-spin motion-reduce:animate-none"
  >
    <circle
      cx="12"
      cy="12"
      r="9"
      fill="none"
      stroke="currentColor"
      strokeOpacity=".3"
      strokeWidth="3"
    />
    <path
      d="M21 12a9 9 0 0 0-9-9"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);
const Check = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5 12l5 5 9-10" />
  </svg>
);
const Cross = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export function StatefulButton({
  onClick,
  children,
  loadingLabel = "処理中…",
  successLabel = "完了しました",
  errorLabel = "失敗しました",
  resetAfter = 2000,
  onStatusChange,
  type = "button",
  className,
  disabled,
  ...rest
}: StatefulButtonProps) {
  const [status, dispatch] = useReducer(statefulReducer, "idle");
  const mounted = useRef(true);
  const busy = useRef(false); // 同じフレーム内の連打にも効くように ref でも持つ
  const timer = useRef<number | undefined>(undefined);
  const notify = useRef(onStatusChange);
  notify.current = onStatusChange;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    notify.current?.(status);
    if ((status === "success" || status === "error") && resetAfter > 0) {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(
        () => mounted.current && dispatch({ type: "reset" }),
        resetAfter,
      );
    }
  }, [status, resetAfter]);

  const handle = (e: MouseEvent<HTMLButtonElement>) => {
    if (disabled || busy.current) {
      e.preventDefault();
      return;
    }
    let result: unknown;
    try {
      result = onClick?.(e);
    } catch {
      dispatch({ type: "start" });
      dispatch({ type: "reject" });
      return;
    }
    if (!isPromiseLike(result)) return;
    busy.current = true;
    window.clearTimeout(timer.current);
    dispatch({ type: "start" });
    Promise.resolve(result).then(
      () => {
        busy.current = false;
        if (mounted.current) dispatch({ type: "resolve" });
      },
      () => {
        busy.current = false;
        if (mounted.current) dispatch({ type: "reject" });
      },
    );
  };

  const loading = status === "loading";
  const label =
    status === "loading"
      ? loadingLabel
      : status === "success"
        ? successLabel
        : status === "error"
          ? errorLabel
          : null;
  const tone =
    status === "success"
      ? "bg-emerald-600"
      : status === "error"
        ? "bg-rose-600"
        : "bg-slate-900 hover:bg-slate-800";

  return (
    <>
      <button
        type={type}
        disabled={disabled}
        aria-disabled={loading || undefined}
        aria-busy={loading || undefined}
        data-status={status}
        onClick={handle}
        className={cx(
          "inline-flex min-w-[9rem] items-center justify-center gap-2 rounded-full px-6 py-2.5 font-medium text-white transition-all duration-300 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          loading && "cursor-progress",
          tone,
          className,
        )}
        {...rest}
      >
        {status === "loading" && <Spinner />}
        {status === "success" && <Check />}
        {status === "error" && <Cross />}
        <span>{label ?? children}</span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {label}
      </span>
    </>
  );
}
