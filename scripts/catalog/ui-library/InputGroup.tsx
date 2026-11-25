/**
 * InputGroup — 入力欄の前後に単位・アイコン・ボタンを付ける（「¥ [ 1,000 ] 円」「https:// [ ] .com」）
 *
 * 設計参考: shadcn/ui InputGroup, Ant Design Input(addonBefore/addonAfter・prefix/suffix), Chakra UI InputGroup
 * - addon は枠の外側に灰色の区画として付く、prefix / suffix は枠の内側に置く
 * - 枠全体に focus-within のリングを付け、どこを押しても入力欄にフォーカスが移る
 * - suffix にボタン（検索・表示切替など）を置いてもクリックが入力欄に奪われない
 * - 入力欄そのものの props（value・onChange・aria-*）はそのまま渡せる
 */

import { forwardRef, InputHTMLAttributes, MouseEvent, ReactNode, useRef } from "react";

interface InputGroupProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> {
  addonBefore?: ReactNode;
  addonAfter?: ReactNode;
  prefix?: ReactNode;
  suffix?: ReactNode;
  invalid?: boolean;
  wrapperClassName?: string;
}

export const InputGroup = forwardRef<HTMLInputElement, InputGroupProps>(function InputGroup(
  { addonBefore, addonAfter, prefix, suffix, invalid, disabled, className = "", wrapperClassName = "", ...rest },
  forwarded
) {
  const inner = useRef<HTMLInputElement | null>(null);

  function setRef(el: HTMLInputElement | null) {
    inner.current = el;
    if (typeof forwarded === "function") forwarded(el);
    else if (forwarded) forwarded.current = el;
  }

  // 枠の余白をクリックしたときも入力欄へ（ボタン・リンクなど操作できる要素は除く）
  function onMouseDown(e: MouseEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement;
    if (t === inner.current || t.closest("button, a, input, select, textarea, [role=button]")) return;
    e.preventDefault();
    inner.current?.focus();
  }

  const addon = "flex items-center bg-slate-50 px-3 text-sm text-slate-500 whitespace-nowrap";
  return (
    <div
      onMouseDown={onMouseDown}
      className={[
        "flex items-stretch overflow-hidden rounded-md border bg-white focus-within:ring-2",
        invalid ? "border-red-500 focus-within:ring-red-200" : "border-slate-300 focus-within:border-blue-500 focus-within:ring-blue-200",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-text",
        wrapperClassName,
      ].join(" ")}
    >
      {addonBefore && <span className={[addon, "border-r border-slate-300"].join(" ")}>{addonBefore}</span>}
      {prefix && <span className="flex items-center pl-3 text-sm text-slate-400">{prefix}</span>}
      <input ref={setRef} disabled={disabled} aria-invalid={invalid || undefined} className={["min-w-0 flex-1 bg-transparent px-3 py-2 text-sm outline-none disabled:cursor-not-allowed", className].join(" ")} {...rest} />
      {suffix && <span className="flex items-center gap-1 pr-2 text-sm text-slate-400">{suffix}</span>}
      {addonAfter && <span className={[addon, "border-l border-slate-300"].join(" ")}>{addonAfter}</span>}
    </div>
  );
});
