/**
 * MaskInput — 「999-9999」「(999) 999-9999」などの書式どおりに入力を整える入力欄
 *
 * 設計参考: Mantine MaskInput, Mantine MaskedDateInput
 * - 書式の記号: 9 = 数字、a = 英字、* = 英数字。それ以外の文字（- / ( ) 空白など）は自動で差し込む
 * - 貼り付け・全角数字（０〜９）にも対応し、書式に合わない文字は捨てる。末尾の区切り記号は次の文字を打つまで出さない
 * - 整形後もカーソル位置を保つ（カーソルより前の文字だけ整形した長さに置き直す）。区切りの直後の Backspace は手前の文字を消す
 * - onChange(整形後, 記号を除いた生の値, 書式を満たしたか)。placeholder は書式から自動生成（maskPlaceholder）
 */

import {
  ChangeEvent,
  InputHTMLAttributes,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const TOKENS: Record<string, RegExp> = {
  "9": /[0-9]/,
  a: /[a-zA-Z]/,
  "*": /[0-9a-zA-Z]/,
};

/** 全角英数字を半角に */
export const toHalfWidth = (s: string) =>
  s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) =>
    String.fromCharCode(c.charCodeAt(0) - 0xfee0),
  );

/** 書式に当てはめる。value = 整形後、raw = 記号を除いた入力、complete = 全桁が埋まった */
export function applyMask(
  input: string,
  mask: string,
): { value: string; raw: string; complete: boolean } {
  const src = toHalfWidth(input);
  let value = "";
  let raw = "";
  let i = 0;
  let m = 0;
  for (; m < mask.length; m++) {
    const token = TOKENS[mask[m]];
    if (token) {
      while (i < src.length && !token.test(src[i])) i++;
      if (i >= src.length) break;
      value += src[i];
      raw += src[i];
      i++;
    } else {
      if (i >= src.length) break;
      value += mask[m];
      if (src[i] === mask[m]) i++;
    }
  }
  return { value, raw, complete: m === mask.length };
}

/**
 * 入力欄の変化（前の表示 prev → ブラウザが作った新しい文字列 input、カーソル caret）を書式に当てはめる。
 * 区切り記号だけを消した場合は手前の入力文字も消す（記号が戻ってきて消せなくなるのを防ぐ）。
 * 戻り値の caret は、カーソルより前の部分だけ整形した長さ
 */
export function maskChange(
  prev: string,
  input: string,
  caret: number,
  mask: string,
): ReturnType<typeof applyMask> & { caret: number } {
  let src = input;
  let pos = caret;
  let result = applyMask(src, mask);
  if (src.length < prev.length && result.value === prev) {
    let p = pos - 1;
    while (p >= 0 && !/[0-9a-zA-Z０-９Ａ-Ｚａ-ｚ]/.test(src[p])) p--;
    if (p >= 0) {
      src = src.slice(0, p) + src.slice(p + 1);
      pos = p;
      result = applyMask(src, mask);
    }
  }
  return { ...result, caret: applyMask(src.slice(0, pos), mask).value.length };
}

/** 書式から placeholder を作る（9・a・* を char に置き換える） */
export const maskPlaceholder = (mask: string, char = "_") =>
  [...mask].map((c) => (TOKENS[c] ? char : c)).join("");

/** 記号を除いた値の文字数 */
export const maskLength = (mask: string) =>
  [...mask].filter((c) => TOKENS[c]).length;

export interface MaskInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange"
> {
  mask: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, raw: string, complete: boolean) => void;
  label?: string;
  description?: string;
  placeholderChar?: string;
}

export function MaskInput({
  mask,
  value,
  defaultValue = "",
  onChange,
  label,
  description,
  placeholderChar = "_",
  placeholder,
  className,
  id,
  ...rest
}: MaskInputProps) {
  const [inner, setInner] = useState(() => applyMask(defaultValue, mask).value);
  const text = value !== undefined ? applyMask(value, mask).value : inner;
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const autoId = useId();
  const inputId = id ?? autoId;

  // 整形で値が変わったあと、カーソルを置き直す
  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    const pos = Math.min(caret.current, ref.current.value.length);
    caret.current = null;
    if (document.activeElement === ref.current)
      ref.current.setSelectionRange(pos, pos);
  });

  function handle(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target.value;
    const r = maskChange(
      text,
      input,
      e.target.selectionStart ?? input.length,
      mask,
    );
    caret.current = r.caret;
    if (value === undefined) setInner(r.value);
    onChange?.(r.value, r.raw, r.complete);
  }

  const descId = description ? `${inputId}-desc` : undefined;
  return (
    <div className="inline-flex flex-col gap-1">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-slate-800">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        inputMode={/^[^a*]*$/.test(mask) ? "numeric" : undefined}
        autoComplete="off"
        {...rest}
        value={text}
        placeholder={placeholder ?? maskPlaceholder(mask, placeholderChar)}
        aria-describedby={descId}
        onChange={handle}
        className={cx(
          "rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-800 shadow-sm outline-none placeholder:text-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
      />
      {description && (
        <span id={descId} className="text-xs text-slate-500">
          {description}
        </span>
      )}
    </div>
  );
}
