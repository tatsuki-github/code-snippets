/**
 * ActionBar — 一覧で行を選んだときに画面下へ出る一括操作バー（「3 件選択中  [エクスポート] [削除]」）
 *
 * 設計参考: Chakra UI ActionBar, Gmail / Google Drive の選択時ツールバー, Material UI DataGrid の一括操作
 * - count が 1 以上の間だけ表示。件数は aria-live で読み上げる（選ぶたびに「3 件選択中」）
 * - Esc または ✕ で選択解除（onClear）。バーは role="toolbar" で ←→ で操作ボタン間を移動
 * - 画面下中央に固定（fixed）。inline を指定すると一覧の直下に置く
 * - 下からせり上がる表示。prefers-reduced-motion ではアニメーションしない
 */

import { KeyboardEvent, ReactNode, useEffect, useRef } from "react";

interface ActionBarProps {
  count: number;
  onClear: () => void;
  children: ReactNode;
  /** 件数の表示（既定: 「n 件選択中」） */
  label?: (count: number) => ReactNode;
  inline?: boolean;
}

export function ActionBar({ count, onClear, children, label = (n) => `${n} 件選択中`, inline = false }: ActionBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const open = count > 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      // 入力中の Esc（IME の取り消しなど）は奪わない
      const t = e.target as HTMLElement;
      if (e.key === "Escape" && !e.isComposing && !t.closest("input, textarea, [contenteditable=true], [role=dialog]")) onClear();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClear]);

  function onKeyDown(e: KeyboardEvent) {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []);
    const pos = items.indexOf(document.activeElement as HTMLElement);
    if (pos < 0) return;
    if (e.key === "ArrowRight") items[(pos + 1) % items.length]?.focus();
    else if (e.key === "ArrowLeft") items[(pos - 1 + items.length) % items.length]?.focus();
    else return;
    e.preventDefault();
  }

  return (
    <div className={inline ? "mt-2" : "pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"}>
      <p aria-live="polite" className="sr-only">
        {open ? label(count) : ""}
      </p>
      <div
        ref={ref}
        role="toolbar"
        aria-label="選択した項目の操作"
        hidden={!open}
        onKeyDown={onKeyDown}
        className={[
          "pointer-events-auto items-center gap-3 rounded-xl bg-slate-900 py-2 pl-4 pr-2 text-sm text-white shadow-xl",
          open ? "flex animate-[actionbar-in_150ms_ease-out] motion-reduce:animate-none" : "",
          inline ? "" : "max-w-full overflow-x-auto",
        ].join(" ")}
      >
        <style>{"@keyframes actionbar-in{from{transform:translateY(12px);opacity:0}to{transform:none;opacity:1}}"}</style>
        <span aria-hidden className="whitespace-nowrap font-medium">
          {label(count)}
        </span>
        <span aria-hidden className="h-5 w-px bg-slate-600" />
        <div className="flex items-center gap-1 [&_button]:whitespace-nowrap [&_button]:rounded-md [&_button]:px-3 [&_button]:py-1.5 [&_button:hover]:bg-slate-700">{children}</div>
        <button type="button" aria-label="選択を解除" onClick={onClear} className="ml-1 rounded-md px-2 py-1.5 text-slate-300 hover:bg-slate-700">
          ✕
        </button>
      </div>
    </div>
  );
}
