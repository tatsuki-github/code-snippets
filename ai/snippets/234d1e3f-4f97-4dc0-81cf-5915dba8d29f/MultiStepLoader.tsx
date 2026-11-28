/**
 * MultiStepLoader — 手順の一覧が順に完了していく、全画面の読み込み表示（「アカウントを準備しています…」など）
 *
 * 設計参考: Aceternity Multi Step Loader
 * - loading の間だけ全画面の幕を出し、duration ごとに次の手順へ進む。loop なら最後の後に最初へ戻る
 * - 各手順の状態（済・実行中・未）は純粋関数 stepStates(current, total)。実行中の行は aria-current="step"
 * - 今の手順名を aria-live="polite" で読み上げる。onClose を渡すと閉じるボタンと Esc で閉じられる
 * - 一覧は実行中の行が中央に来るよう縦にずらす。prefers-reduced-motion ではずらす遷移を付けない
 */

import { useEffect, useRef, useState } from "react";

export type StepState = "done" | "current" | "pending";

/** current 番目を実行中としたときの各手順の状態 */
export function stepStates(current: number, total: number): StepState[] {
  return Array.from({ length: total }, (_, i) =>
    i < current ? "done" : i === current ? "current" : "pending",
  );
}

/** 次の手順の番号（loop しないなら最後で止まる） */
export const nextStep = (current: number, total: number, loop: boolean) =>
  current + 1 < total ? current + 1 : loop ? 0 : current;

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

interface MultiStepLoaderProps {
  steps: { text: string }[];
  loading: boolean;
  /** 1 手順あたりの ms */
  duration?: number;
  loop?: boolean;
  onClose?: () => void;
  /** 全体の名前 */
  label?: string;
}

export function MultiStepLoader({
  steps,
  loading,
  duration = 1500,
  loop = true,
  onClose,
  label = "読み込み中",
}: MultiStepLoaderProps) {
  const reduced = useReducedMotion();
  const [current, setCurrent] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!loading) {
      setCurrent(0);
      return;
    }
    const t = setInterval(
      () => setCurrent((c) => nextStep(c, steps.length, loop)),
      duration,
    );
    return () => clearInterval(t);
  }, [loading, duration, loop, steps.length]);

  useEffect(() => {
    if (!loading) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && onCloseRef.current?.();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [loading]);

  if (!loading) return null;
  const states = stepStates(current, steps.length);
  const ROW = 44;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-white/80 backdrop-blur-xl"
    >
      <p aria-live="polite" className="sr-only">
        {steps[current]?.text}
      </p>
      <div className="relative h-80 w-full max-w-md overflow-hidden [mask-image:linear-gradient(transparent,black_30%,black_70%,transparent)]">
        <ol
          className="absolute inset-x-0 top-1/2"
          style={{
            transform: `translateY(${-(current + 0.5) * ROW}px)`,
            transition: reduced
              ? undefined
              : "transform 450ms cubic-bezier(.3,1,.4,1)",
          }}
        >
          {steps.map((s, i) => {
            const st = states[i];
            return (
              <li
                key={`${i}-${s.text}`}
                aria-current={st === "current" ? "step" : undefined}
                className="flex items-center gap-3 px-8"
                style={{
                  height: ROW,
                  opacity:
                    st === "current"
                      ? 1
                      : Math.max(0.2, 1 - Math.abs(i - current) * 0.25),
                  transition: reduced ? undefined : "opacity 300ms",
                }}
              >
                <span
                  aria-hidden="true"
                  className={[
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                    st === "pending"
                      ? "border-2 border-slate-300"
                      : st === "current"
                        ? "bg-sky-500 text-white"
                        : "bg-emerald-500 text-white",
                  ].join(" ")}
                >
                  {st !== "pending" && (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-3.5 w-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    >
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  )}
                </span>
                <span
                  className={[
                    "text-base",
                    st === "current"
                      ? "font-semibold text-slate-900"
                      : "text-slate-600",
                  ].join(" ")}
                >
                  {s.text}
                  <span className="sr-only">
                    {st === "done"
                      ? "（完了）"
                      : st === "current"
                        ? "（実行中）"
                        : "（未着手）"}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      {onClose && (
        <button
          ref={closeRef}
          type="button"
          aria-label="読み込み表示を閉じる"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      )}
    </div>
  );
}
