/**
 * OtpInput — 認証コード入力（自動フォーカス移動・貼り付け・Backspace 対応）
 *
 * 設計参考: shadcn/ui Input OTP, Vuetify v-otp-input
 */

import { ClipboardEvent, KeyboardEvent, useRef } from "react";

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  onComplete?: (value: string) => void;
  numericOnly?: boolean;
  disabled?: boolean;
  className?: string;
}

export function OtpInput({
  value,
  onChange,
  length = 6,
  onComplete,
  numericOnly = true,
  disabled,
  className = "",
}: OtpInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const chars = Array.from({ length }, (_, i) => value[i] ?? "");
  const valid = (s: string) => (numericOnly ? /^\d*$/.test(s) : true);

  function update(next: string) {
    onChange(next);
    if (next.length === length) onComplete?.(next);
  }

  function handleChange(i: number, raw: string) {
    const input = raw.slice(-1);
    if (!valid(input)) return;
    const next = chars.map((c, j) => (j === i ? input : c)).join("").slice(0, length);
    update(next);
    if (input && i < length - 1) refs.current[i + 1]?.focus();
  }

  function handleKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !chars[i] && i > 0) {
      e.preventDefault();
      update(chars.map((c, j) => (j === i - 1 ? "" : c)).join(""));
      refs.current[i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").trim().slice(0, length);
    if (!valid(pasted)) return;
    update(pasted);
    refs.current[Math.min(pasted.length, length - 1)]?.focus();
  }

  return (
    <div className={["flex gap-2", className].filter(Boolean).join(" ")} role="group" aria-label="認証コード">
      {chars.map((c, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={c}
          disabled={disabled}
          inputMode={numericOnly ? "numeric" : "text"}
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`${i + 1}桁目`}
          maxLength={2}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className="h-12 w-10 rounded-md border border-slate-300 text-center text-lg font-semibold text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
        />
      ))}
    </div>
  );
}
