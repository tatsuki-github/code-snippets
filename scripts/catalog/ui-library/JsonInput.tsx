/**
 * JsonInput — JSON を書く複数行の入力欄（形式チェック・整形・圧縮）
 *
 * 設計参考: Mantine JsonInput
 * - ぼかし（blur）時に JSON.parse で検証し、誤りは行・列つきで aria-invalid と説明文に出す（入力中は責めない）
 * - formatOnBlur で正しい JSON をぼかし時に整形する。「整形」「圧縮」ボタンも出せる（誤りがあれば押せない）
 * - 空欄は正しい扱い（必須かどうかは呼び出し側）。Tab はフォーカス移動のまま（キーボードで抜け出せなくしない）
 * - 誤りの位置は「position N」「line L column C」形式のエラーから求め、読めなければ行を出さない
 */

import { ChangeEvent, useId, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type JsonCheck =
  | { ok: true; value: unknown }
  | { ok: false; message: string; line?: number; column?: number };

/** 文字位置 → 行・列（1 始まり） */
export function positionToLineColumn(
  text: string,
  pos: number,
): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, pos));
  const lines = before.split("\n");
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

/** JSON として正しいか。空欄は ok（value は undefined） */
export function validateJson(text: string): JsonCheck {
  if (text.trim() === "") return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const lc = /line (\d+) column (\d+)/i.exec(msg);
    if (lc)
      return {
        ok: false,
        message: msg,
        line: Number(lc[1]),
        column: Number(lc[2]),
      };
    const pos = /position (\d+)/i.exec(msg);
    if (pos)
      return {
        ok: false,
        message: msg,
        ...positionToLineColumn(text, Number(pos[1])),
      };
    if (/unexpected end/i.test(msg))
      return {
        ok: false,
        message: msg,
        ...positionToLineColumn(text, text.length),
      };
    return { ok: false, message: msg };
  }
}

/** 整形（誤りがあれば元のまま返す） */
export function formatJson(text: string, indent: number | string = 2): string {
  const r = validateJson(text);
  return r.ok && r.value !== undefined
    ? JSON.stringify(r.value, null, indent)
    : text;
}

/** 圧縮（空白を除いた 1 行） */
export function minifyJson(text: string): string {
  const r = validateJson(text);
  return r.ok && r.value !== undefined ? JSON.stringify(r.value) : text;
}

export interface JsonInputProps {
  label?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  formatOnBlur?: boolean;
  /** 整形・圧縮ボタンを出す */
  withToolbar?: boolean;
  indent?: number;
  rows?: number;
  placeholder?: string;
  /** 誤りの文言の先頭（既定: JSON の形式が正しくありません） */
  validationError?: string;
  description?: string;
  disabled?: boolean;
  readOnly?: boolean;
  name?: string;
  className?: string;
}

export function JsonInput({
  label,
  value,
  defaultValue = "",
  onChange,
  formatOnBlur = false,
  withToolbar = true,
  indent = 2,
  rows = 8,
  placeholder,
  validationError = "JSON の形式が正しくありません",
  description,
  disabled,
  readOnly,
  name,
  className,
}: JsonInputProps) {
  const id = useId();
  const [inner, setInner] = useState(defaultValue);
  const text = value ?? inner;
  const [error, setError] = useState<JsonCheck | null>(null);

  function set(next: string) {
    if (value === undefined) setInner(next);
    onChange?.(next);
  }

  function check(next: string) {
    const r = validateJson(next);
    setError(r.ok ? null : r);
    return r;
  }

  function onBlur() {
    const r = check(text);
    if (r.ok && formatOnBlur && r.value !== undefined) {
      const f = JSON.stringify(r.value, null, indent);
      if (f !== text) set(f);
    }
  }

  function onInput(e: ChangeEvent<HTMLTextAreaElement>) {
    set(e.target.value);
    // 直したらすぐに誤り表示を消す（新しい誤りはぼかし時に出す）
    if (error && validateJson(e.target.value).ok) setError(null);
  }

  const invalid = error !== null && !error.ok;
  const where =
    invalid && error.line
      ? `（${error.line} 行目 ${error.column} 文字目付近）`
      : "";
  const valid = validateJson(text).ok;
  const descId = `${id}-desc`;
  const errId = `${id}-err`;
  const btn =
    "rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className={cx("flex flex-col gap-1", className)}>
      {(label || withToolbar) && (
        <div className="flex items-end justify-between gap-2">
          {label ? (
            <label
              htmlFor={`${id}-input`}
              className="text-sm font-medium text-slate-800"
            >
              {label}
            </label>
          ) : (
            <span />
          )}
          {withToolbar && !readOnly && (
            <div role="toolbar" aria-label="JSON の操作" className="flex gap-1">
              <button
                type="button"
                className={btn}
                disabled={disabled || !valid || !text.trim()}
                onClick={() => set(formatJson(text, indent))}
              >
                整形
              </button>
              <button
                type="button"
                className={btn}
                disabled={disabled || !valid || !text.trim()}
                onClick={() => set(minifyJson(text))}
              >
                圧縮
              </button>
            </div>
          )}
        </div>
      )}
      <textarea
        id={`${id}-input`}
        name={name}
        value={text}
        rows={rows}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        aria-invalid={invalid || undefined}
        aria-describedby={
          [description && descId, invalid && errId].filter(Boolean).join(" ") ||
          undefined
        }
        onChange={onInput}
        onBlur={onBlur}
        className={cx(
          "w-full resize-y rounded-md border bg-white px-3 py-2 font-mono text-[13px] leading-5 text-slate-800 shadow-sm outline-none",
          invalid
            ? "border-red-500 focus:ring-2 focus:ring-red-500/30"
            : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30",
          disabled && "cursor-not-allowed opacity-50",
        )}
      />
      {description && (
        <span id={descId} className="text-xs text-slate-500">
          {description}
        </span>
      )}
      {invalid && (
        <span id={errId} role="alert" className="text-xs text-red-600">
          {validationError}
          {where}
        </span>
      )}
    </div>
  );
}
