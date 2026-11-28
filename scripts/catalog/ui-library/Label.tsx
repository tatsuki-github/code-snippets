/**
 * Label — 入力欄に関連付けるラベル
 *
 * 設計参考: shadcn/ui Label
 * - htmlFor で入力欄と結び付ける（ラベルを押すと入力欄にフォーカス・チェックが切り替わる）
 * - required で「*」を付け、読み上げでは「必須」と伝える。disabled で薄く表示する
 * - 説明文やエラーまでまとめて関連付けるなら FormField（フォーム項目）を使う
 */

import { LabelHTMLAttributes } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
  disabled?: boolean;
}

export function Label({
  required = false,
  disabled = false,
  className,
  children,
  ...rest
}: LabelProps) {
  return (
    <label
      data-disabled={disabled || undefined}
      className={cx(
        "inline-flex select-none items-center gap-1 text-sm font-medium leading-none text-slate-800",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        className,
      )}
      {...rest}
    >
      {children}
      {required && (
        <>
          <span aria-hidden="true" className="text-red-600">
            *
          </span>
          <span className="sr-only">（必須）</span>
        </>
      )}
    </label>
  );
}
