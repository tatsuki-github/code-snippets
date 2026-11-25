/**
 * SplitButton / ButtonGroup — 主操作ボタン + ▾ で別の操作を選ぶ分割ボタンと、ボタンを連結するグループ
 *
 * 設計参考: Material UI SplitButton・ButtonGroup, Ant Design Dropdown.Button, shadcn/ui ButtonGroup
 * - 左側は「いま選ばれている操作」をすぐ実行し、右の ▾ でメニューを開いて別の操作を選ぶ
 * - rememberLast で、メニューから選んだ操作を次から主操作にする（「下書き保存」を続けて押す運用向け）
 * - メニューは ↑↓・Home/End・Enter・Esc に対応し、閉じたら ▾ ボタンへフォーカスを戻す
 * - ButtonGroup は角丸と境界線をつなげるだけの入れ物（role="group"）
 */

import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";

export function ButtonGroup({ children, "aria-label": ariaLabel, className = "" }: { children: ReactNode; "aria-label"?: string; className?: string }) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={[
        "inline-flex isolate [&>*:first-child]:rounded-l-md [&>*:last-child]:rounded-r-md [&>*:not(:first-child)]:-ml-px [&>*]:rounded-none [&>*]:focus-visible:z-10",
        className,
      ].join(" ")}
    >
      {children}
    </div>
  );
}

export interface SplitAction {
  key: string;
  label: string;
  onSelect: () => void;
  disabled?: boolean;
}

interface SplitButtonProps {
  actions: SplitAction[];
  /** 最初の主操作（既定は先頭） */
  defaultKey?: string;
  /** メニューで選んだ操作を主操作として覚える */
  rememberLast?: boolean;
  disabled?: boolean;
  className?: string;
}

const btn = "relative border border-blue-700 bg-blue-600 px-3 py-1.5 text-sm font-medium text-white outline-none hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-300 disabled:opacity-50";

export function SplitButton({ actions, defaultKey, rememberLast = false, disabled = false, className = "" }: SplitButtonProps) {
  const id = useId();
  const [primaryKey, setPrimaryKey] = useState(defaultKey ?? actions[0]?.key);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const primary = actions.find((a) => a.key === primaryKey) ?? actions[0];
  const enabled = actions.map((a, i) => (a.disabled ? -1 : i)).filter((i) => i >= 0);

  useEffect(() => {
    if (open) itemRefs.current[enabled[0]]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function close() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  function onMenuKeyDown(e: KeyboardEvent) {
    const pos = enabled.indexOf(itemRefs.current.indexOf(document.activeElement as HTMLButtonElement));
    const go = (p: number) => itemRefs.current[enabled[(p + enabled.length) % enabled.length]]?.focus();
    if (e.key === "ArrowDown") go(pos + 1);
    else if (e.key === "ArrowUp") go(pos - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(enabled.length - 1);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") setOpen(false);
    else return;
    if (e.key !== "Tab") e.preventDefault();
  }

  if (!primary) return null;
  return (
    <div ref={rootRef} className={["relative inline-block", className].join(" ")}>
      <ButtonGroup aria-label={`${primary.label}とその他の操作`}>
        <button type="button" disabled={disabled || primary.disabled} onClick={primary.onSelect} className={btn}>
          {primary.label}
        </button>
        <button
          ref={toggleRef}
          type="button"
          aria-label="その他の操作"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={id}
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className={[btn, "px-2"].join(" ")}
        >
          <span aria-hidden>▾</span>
        </button>
      </ButtonGroup>
      {open && (
        <div id={id} role="menu" onKeyDown={onMenuKeyDown} className="absolute right-0 z-50 mt-1 min-w-full rounded-md border border-slate-200 bg-white p-1 shadow-lg">
          {actions.map((a, i) => (
            <button
              key={a.key}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={a.disabled || undefined}
              onClick={() => {
                if (a.disabled) return;
                if (rememberLast) setPrimaryKey(a.key);
                a.onSelect();
                close();
              }}
              className={[
                "flex w-full items-center justify-between gap-4 whitespace-nowrap rounded px-3 py-1.5 text-left text-sm outline-none",
                a.disabled ? "cursor-not-allowed text-slate-400" : "text-slate-700 hover:bg-slate-100 focus:bg-slate-100",
              ].join(" ")}
            >
              {a.label}
              {a.key === primary.key && <span className="text-xs text-slate-400">既定</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
