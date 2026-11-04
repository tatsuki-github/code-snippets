/**
 * Select — セレクトボックス（ネイティブ select ラッパー）
 *
 * 設計原則（Refactoring UI）:
 * - Input と同一スタイルシステムで統一感を維持
 * - ラベル上部配置 + インラインエラー表示
 * - カスタムの矢印アイコンで見た目を統一
 */

import { forwardRef, SelectHTMLAttributes, useId } from "react";

interface SelectOption {
  label: string;
  value: string;
  disabled?: boolean;
}

interface SelectGroup {
  label: string;
  options: SelectOption[];
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  options?: SelectOption[];
  groups?: SelectGroup[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      hint,
      error,
      placeholder,
      options = [],
      groups = [],
      id: propId,
      className = "",
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const id = propId ?? generatedId;
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;
    const hasError = Boolean(error);

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={id} className="text-sm font-medium text-slate-700">
            {label}
            {props.required && (
              <span className="ml-1 text-red-500" aria-hidden="true">*</span>
            )}
          </label>
        )}

        <div className="relative">
          <select
            ref={ref}
            id={id}
            aria-invalid={hasError}
            aria-describedby={
              [hasError ? errorId : null, hint ? hintId : null]
                .filter(Boolean)
                .join(" ") || undefined
            }
            className={[
              "w-full appearance-none px-3 py-2 pr-9 text-sm",
              "bg-white border rounded-md outline-none",
              "text-slate-900 transition-colors duration-150",
              "disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-50",
              hasError
                ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                : "border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500",
              className,
            ]
              .filter(Boolean)
              .join(" ")}
            {...props}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
            {groups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          {/* カスタム矢印 */}
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-400">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </div>

        {hint && !hasError && (
          <p id={hintId} className="text-xs text-slate-500">{hint}</p>
        )}
        {hasError && (
          <p id={errorId} className="text-xs text-red-600" role="alert">{error}</p>
        )}
      </div>
    );
  }
);

Select.displayName = "Select";

// 使用例:
// <Select
//   label="都道府県"
//   placeholder="選択してください"
//   options={[
//     { value: "tokyo", label: "東京都" },
//     { value: "osaka", label: "大阪府" },
//   ]}
//   required
// />
