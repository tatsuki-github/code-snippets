/**
 * Toolbar — 書式ボタンなどを並べるツールバー（role="toolbar"・roving tabindex）
 *
 * 設計参考: Vuetify v-toolbar, Radix Toolbar, WAI-ARIA APG Toolbar
 * - Tab ではツールバー全体で 1 回だけ止まり、中は ←→（縦なら ↑↓）・Home/End で移動する
 * - 最後にフォーカスした項目を覚えておき、Tab で戻ってきたときにそこへ戻る
 * - ToolbarToggle は aria-pressed の押しボタン、ToolbarSeparator は区切り線
 * - 無効（disabled）の項目は飛ばす
 */

import { ButtonHTMLAttributes, KeyboardEvent, ReactNode, useEffect, useRef } from "react";

const ITEM = "[data-toolbar-item]:not([disabled])";

interface ToolbarProps {
  children: ReactNode;
  "aria-label": string;
  orientation?: "horizontal" | "vertical";
  className?: string;
}

export function Toolbar({ children, "aria-label": ariaLabel, orientation = "horizontal", className = "" }: ToolbarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const items = () => Array.from(ref.current?.querySelectorAll<HTMLElement>(ITEM) ?? []);

  // 子の増減に合わせて tabindex を付け直す（0 は 1 個だけ）
  useEffect(() => {
    const list = items();
    if (list.length === 0) return;
    const current = list.find((el) => el.tabIndex === 0) ?? list[0];
    list.forEach((el) => (el.tabIndex = el === current ? 0 : -1));
  });

  function focusAt(list: HTMLElement[], i: number) {
    list.forEach((el, j) => (el.tabIndex = j === i ? 0 : -1));
    list[i]?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    const list = items();
    const pos = list.indexOf(document.activeElement as HTMLElement);
    if (pos < 0) return;
    const next = orientation === "horizontal" ? "ArrowRight" : "ArrowDown";
    const prev = orientation === "horizontal" ? "ArrowLeft" : "ArrowUp";
    if (e.key === next) focusAt(list, (pos + 1) % list.length);
    else if (e.key === prev) focusAt(list, (pos - 1 + list.length) % list.length);
    else if (e.key === "Home") focusAt(list, 0);
    else if (e.key === "End") focusAt(list, list.length - 1);
    else return;
    e.preventDefault();
  }

  function onFocus(e: React.FocusEvent) {
    // マウスで直接クリックした項目も「最後の位置」として覚える
    const list = items();
    const i = list.indexOf(e.target as HTMLElement);
    if (i >= 0) list.forEach((el, j) => (el.tabIndex = j === i ? 0 : -1));
  }

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={ariaLabel}
      aria-orientation={orientation}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      className={["flex gap-1 rounded-md border border-slate-200 bg-white p-1", orientation === "vertical" ? "flex-col" : "flex-wrap items-center", className].join(" ")}
    >
      {children}
    </div>
  );
}

const itemClass =
  "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded px-2 text-sm text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40";

export function ToolbarButton({ className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" data-toolbar-item="" tabIndex={-1} className={[itemClass, className].join(" ")} {...rest} />;
}

interface ToolbarToggleProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
}

export function ToolbarToggle({ pressed, onPressedChange, className = "", ...rest }: ToolbarToggleProps) {
  return (
    <button
      type="button"
      data-toolbar-item=""
      tabIndex={-1}
      aria-pressed={pressed}
      onClick={() => onPressedChange(!pressed)}
      className={[itemClass, pressed ? "bg-blue-100 text-blue-800 hover:bg-blue-100" : "", className].join(" ")}
      {...rest}
    />
  );
}

export function ToolbarSeparator() {
  return <div role="separator" className="mx-1 h-5 w-px self-center bg-slate-200" />;
}
