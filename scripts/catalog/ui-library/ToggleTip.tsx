/**
 * ToggleTip — ⓘ ボタンを押すと補足説明を開閉するヒント（ホバーで出るツールチップと違い、タッチ端末でも使える）
 *
 * 設計参考: Chakra UI Toggle Tip, Inclusive Components「Tooltips & Toggletips」
 * - ボタンは aria-expanded と aria-controls を持ち、名前は既定で「詳細情報」（label で変更）
 * - 吹き出しは常に置いてある aria-live="polite" の領域で、開いたときに中身を入れる（読み上げが内容を伝える）
 * - もう一度押す・Esc（ボタンへフォーカスを戻す）・外側を押すで閉じる。上下左右に出せる
 * - 吹き出しの中にリンクを置いてもよい（フォーカスが吹き出しへ移っても閉じない）
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

export type ToggleTipPlacement = "top" | "bottom" | "start" | "end";

const PLACE: Record<ToggleTipPlacement, string> = {
  top: "bottom-full left-1/2 mb-2 -translate-x-1/2",
  bottom: "top-full left-1/2 mt-2 -translate-x-1/2",
  start: "right-full top-1/2 mr-2 -translate-y-1/2",
  end: "left-full top-1/2 ml-2 -translate-y-1/2",
};

/** 押されたキー・場所から閉じるべきか */
export function shouldCloseToggleTip(
  event: { type: string; key?: string; target?: Node | null },
  root: Element | null,
): boolean {
  if (event.type === "keydown") return event.key === "Escape";
  if (event.type === "pointerdown")
    return !!root && !!event.target && !root.contains(event.target);
  return false;
}

export interface ToggleTipProps {
  content: ReactNode;
  label?: string;
  placement?: ToggleTipPlacement;
  /** ⓘ の代わりのボタンの中身 */
  icon?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

export function ToggleTip({
  content,
  label = "詳細情報",
  placement = "top",
  icon,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  className = "",
}: ToggleTipProps) {
  const id = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [inner, setInner] = useState(defaultOpen);
  const open = openProp ?? inner;
  const setOpen = (v: boolean) => {
    if (openProp === undefined) setInner(v);
    onOpenChange?.(v);
  };
  const setOpenRef = useRef(setOpen);
  useEffect(() => {
    setOpenRef.current = setOpen;
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        shouldCloseToggleTip({ type: "keydown", key: e.key }, rootRef.current)
      ) {
        setOpenRef.current(false);
        buttonRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (
        shouldCloseToggleTip(
          { type: "pointerdown", target: e.target as Node },
          rootRef.current,
        )
      )
        setOpenRef.current(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <span
      ref={rootRef}
      className={`relative inline-flex align-middle ${className}`}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-tip`}
        onClick={() => setOpen(!open)}
        className="inline-flex size-5 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        {icon ?? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </svg>
        )}
      </button>
      <span
        id={`${id}-tip`}
        role="status"
        aria-live="polite"
        className={`absolute z-30 ${PLACE[placement]} ${open ? "" : "pointer-events-none"}`}
      >
        {open && (
          <span className="block w-max max-w-64 rounded-md bg-slate-900 px-3 py-2 text-xs leading-relaxed text-white shadow-lg">
            {content}
          </span>
        )}
      </span>
    </span>
  );
}
