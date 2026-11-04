/**
 * Input — フォーム入力フィールド（ラベル上部配置 + フローティングラベル対応）
 *
 * 設計原則（Refactoring UI）:
 * - ラベルはフィールド上部に配置（スキャンしやすい）
 * - エラーはインライン（フィールド直下）で表示
 * - フォーカス時はボーダー色で状態を明示
 * - disabled / readonly の視覚的区別
 */

import { forwardRef, InputHTMLAttributes, ReactNode, useId } from "react";

type InputVariant = "border" | "underline" | "soft";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  variant?: InputVariant;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
}

const variantClasses: Record<
  InputVariant,
  { base: string; focus: string; error: string }
> = {
  border: {
    base: "border border-slate-300 rounded-md bg-white px-3 py-2",
    focus: "focus:border-blue-500 focus:ring-1 focus:ring-blue-500",
    error: "border-red-400 focus:border-red-500 focus:ring-red-500",
  },
  underline: {
    base: "border-b border-slate-300 bg-transparent px-0 py-2",
    focus: "focus:border-blue-500",
    error: "border-red-400 focus:border-red-500",
  },
  soft: {
    base: "border border-transparent rounded-md bg-slate-100 px-3 py-2",
    focus: "focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500",
    error: "bg-red-50 border-red-400 focus:border-red-500 focus:ring-red-500",
  },
};

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      hint,
      error,
      variant = "border",
      startIcon,
      endIcon,
      id: propId,
      className = "",
      disabled,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const id = propId ?? generatedId;
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;

    const v = variantClasses[variant];
    const hasError = Boolean(error);

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label
            htmlFor={id}
            className="text-sm font-medium text-slate-700"
          >
            {label}
            {props.required && (
              <span className="ml-1 text-red-500" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative flex items-center">
          {startIcon && (
            <span className="absolute left-3 text-slate-400 pointer-events-none">
              {startIcon}
            </span>
          )}

          <input
            ref={ref}
            id={id}
            disabled={disabled}
            aria-invalid={hasError}
            aria-describedby={
              [hasError ? errorId : null, hint ? hintId : null]
                .filter(Boolean)
                .join(" ") || undefined
            }
            className={[
              "w-full text-sm text-slate-900 outline-none transition-colors duration-150",
              "placeholder:text-slate-400",
              "disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-50",
              v.base,
              hasError ? v.error : v.focus,
              startIcon ? "pl-9" : "",
              endIcon ? "pr-9" : "",
              className,
            ]
              .filter(Boolean)
              .join(" ")}
            {...props}
          />

          {endIcon && (
            <span className="absolute right-3 text-slate-400 pointer-events-none">
              {endIcon}
            </span>
          )}
        </div>

        {hint && !hasError && (
          <p id={hintId} className="text-xs text-slate-500">
            {hint}
          </p>
        )}

        {hasError && (
          <p id={errorId} className="text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

// 使用例:
// <Input label="メールアドレス" type="email" placeholder="name@example.com" required />
// <Input label="検索" variant="soft" hint="Enterで検索" />
// <Input label="パスワード" type="password" error="8文字以上で入力してください" />
