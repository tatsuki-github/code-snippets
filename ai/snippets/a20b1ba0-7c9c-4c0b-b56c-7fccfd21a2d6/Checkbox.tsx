/**
 * Checkbox — ラベル・説明・不確定状態に対応したチェックボックス
 *
 * 設計参考: shadcn/ui Checkbox, Material UI Checkbox
 * - ネイティブ input を使うためフォーム送信・キーボード操作がそのまま動く
 * - indeterminate は「一部選択」の親チェックボックス用
 */

import { InputHTMLAttributes, forwardRef, useEffect, useId, useRef } from "react";

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  label?: string;
  description?: string;
  indeterminate?: boolean;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, indeterminate = false, className = "", id, ...props },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const innerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (innerRef.current) innerRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <div className={["flex items-start gap-3", className].filter(Boolean).join(" ")}>
      <input
        {...props}
        id={inputId}
        type="checkbox"
        ref={(node) => {
          innerRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        aria-checked={indeterminate ? "mixed" : undefined}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
      />
      {(label || description) && (
        <label htmlFor={inputId} className="cursor-pointer select-none text-sm">
          {label && <span className="block font-medium text-slate-900">{label}</span>}
          {description && <span className="block text-slate-500">{description}</span>}
        </label>
      )}
    </div>
  );
});
