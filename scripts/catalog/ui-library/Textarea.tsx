/**
 * Textarea — 自動リサイズ・文字数カウンター付きテキストエリア
 *
 * 設計参考: Material UI TextField(multiline), Vuetify v-textarea(auto-grow, counter)
 * - maxLength を指定すると残り文字数を表示
 * - autoResize は内容に合わせて高さを伸ばす（maxRows で上限）
 */

import { TextareaHTMLAttributes, forwardRef, useCallback, useEffect, useId, useRef, useState } from "react";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  autoResize?: boolean;
  maxRows?: number;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, helperText, autoResize = true, maxRows = 8, maxLength, value, defaultValue, className = "", id, onChange, ...props },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const inner = useRef<HTMLTextAreaElement | null>(null);
  // 非制御（value 未指定）でも文字数を数えられるよう、入力内容の長さを自前で保持する
  const [typedLength, setTypedLength] = useState(String(defaultValue ?? "").length);

  const resize = useCallback(() => {
    const el = inner.current;
    if (!el || !autoResize) return;
    el.style.height = "auto";
    const line = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.style.height = `${Math.min(el.scrollHeight, line * maxRows + 24)}px`;
  }, [autoResize, maxRows]);

  useEffect(resize, [resize, value]);

  const length = value !== undefined ? String(value).length : typedLength;

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </label>
      )}
      <textarea
        {...props}
        id={inputId}
        ref={(node) => {
          inner.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        value={value}
        defaultValue={defaultValue}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        onChange={(e) => {
          setTypedLength(e.target.value.length);
          onChange?.(e);
          resize();
        }}
        className={[
          "block w-full resize-none rounded-md border px-3 py-2 text-sm text-slate-900 shadow-sm",
          "placeholder:text-slate-400 focus:outline-none focus:ring-2",
          error ? "border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-blue-500 focus:ring-blue-500",
          "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
        ].join(" ")}
      />
      <div className="mt-1 flex justify-between gap-4 text-xs">
        <span className={error ? "text-red-600" : "text-slate-500"}>{error ?? helperText}</span>
        {maxLength !== undefined && (
          <span className={length >= maxLength ? "text-red-600" : "text-slate-400"}>
            {length}/{maxLength}
          </span>
        )}
      </div>
    </div>
  );
});
