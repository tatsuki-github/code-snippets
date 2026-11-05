/**
 * Stepper — 進行状況を示すステップ表示（横・縦）
 *
 * 設計参考: Material UI Stepper, Vuetify v-stepper
 * - 完了 / 現在 / 未着手を判定し、現在に aria-current="step"
 * - onStepClick を渡すと完了済みステップへ戻れる
 */

import { ReactNode } from "react";

export interface Step {
  label: string;
  description?: string;
  icon?: ReactNode;
}

interface StepperProps {
  steps: Step[];
  current: number;
  onStepClick?: (index: number) => void;
  orientation?: "horizontal" | "vertical";
  className?: string;
}

export function Stepper({ steps, current, onStepClick, orientation = "horizontal", className = "" }: StepperProps) {
  const vertical = orientation === "vertical";

  return (
    <ol className={[vertical ? "flex flex-col" : "flex items-start", className].join(" ")}>
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        const clickable = Boolean(onStepClick) && done;
        const circle = (
          <span
            className={[
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold",
              done ? "border-blue-600 bg-blue-600 text-white" : active ? "border-blue-600 bg-white text-blue-600" : "border-slate-300 bg-white text-slate-400",
            ].join(" ")}
          >
            {done ? "✓" : step.icon ?? i + 1}
          </span>
        );
        const text = (
          <span className={vertical ? "text-left" : "mt-2 block text-center"}>
            <span className={["block text-sm font-medium", active || done ? "text-slate-900" : "text-slate-500"].join(" ")}>{step.label}</span>
            {step.description && <span className="block text-xs text-slate-500">{step.description}</span>}
          </span>
        );
        return (
          <li key={i} aria-current={active ? "step" : undefined} className={vertical ? "flex gap-3" : "flex flex-1 flex-col items-center"}>
            {vertical ? (
              <>
                <div className="flex flex-col items-center">
                  {circle}
                  {i < steps.length - 1 && <span className={["my-1 w-0.5 flex-1 min-h-[1.5rem]", done ? "bg-blue-600" : "bg-slate-200"].join(" ")} />}
                </div>
                <div className="pb-6 pt-1">{text}</div>
              </>
            ) : (
              <>
                <div className="flex w-full items-center">
                  <span className={["h-0.5 flex-1", i === 0 ? "bg-transparent" : done || active ? "bg-blue-600" : "bg-slate-200"].join(" ")} />
                  {clickable ? (
                    <button type="button" onClick={() => onStepClick?.(i)} aria-label={`${step.label} に戻る`} className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                      {circle}
                    </button>
                  ) : (
                    circle
                  )}
                  <span className={["h-0.5 flex-1", i === steps.length - 1 ? "bg-transparent" : done ? "bg-blue-600" : "bg-slate-200"].join(" ")} />
                </div>
                {text}
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}
