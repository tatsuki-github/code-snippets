/**
 * PasswordInput — 表示切り替えと強度メーター付きパスワード入力
 *
 * 設計参考: Vuetify v-text-field(type=password, append-inner-icon), Material UI OutlinedInput(adornment)
 * - 強度は長さ・文字種の多様性で 0〜4 に簡易判定（本番の検証はサーバー側で行う）
 * - autoComplete に new-password / current-password を指定できる
 */

import { InputHTMLAttributes, useId, useState } from "react";

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  showStrength?: boolean;
  error?: string;
}

export function scorePassword(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (kinds >= 3) score++;
  if (kinds === 4 && pw.length >= 10) score++;
  return Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
}

const LABELS = ["", "弱い", "やや弱い", "普通", "強い"];
const COLORS = ["bg-slate-200", "bg-red-500", "bg-amber-500", "bg-lime-500", "bg-emerald-500"];

export function PasswordInput({ value, onChange, label, showStrength = false, error, id, className = "", ...props }: PasswordInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [visible, setVisible] = useState(false);
  const score = scorePassword(value);

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          {...props}
          id={inputId}
          type={visible ? "text" : "password"}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={showStrength ? `${inputId}-strength` : undefined}
          onChange={(e) => onChange(e.target.value)}
          className={["block w-full rounded-md border px-3 py-2 pr-16 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2", error ? "border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-blue-500 focus:ring-blue-500"].join(" ")}
        />
        <button
          type="button"
          aria-pressed={visible}
          aria-label={visible ? "パスワードを隠す" : "パスワードを表示"}
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
        >
          {visible ? "隠す" : "表示"}
        </button>
      </div>
      {showStrength && (
        <div id={`${inputId}-strength`} className="mt-2" aria-live="polite">
          <div className="flex gap-1">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={["h-1.5 flex-1 rounded-full", n <= score ? COLORS[score] : "bg-slate-200"].join(" ")} />
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">{value ? `強度: ${LABELS[score] || "弱い"}` : "8文字以上・大小英字・数字・記号を組み合わせてください"}</p>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
