/**
 * Notch — 画面上端に固定された小さな島。押すと広がって通知や操作を表示する（Dynamic Island 風）
 *
 * 設計参考: Aceternity Notch
 * - 閉じているときは短い要約（collapsed）、開くと中身（children）を表示する。大きさは notchSize で決める
 * - トリガーは aria-expanded / aria-controls を持つボタン。Esc と外側クリックで閉じ、閉じたらボタンへ戻る
 * - open / onOpenChange で外から制御もできる（通知が来たら自動で開く等）
 * - 幅・高さ・角丸の変化はばね風の cubic-bezier。prefers-reduced-motion では一瞬で切り替える
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

export interface NotchSizes {
  collapsed?: [number, number];
  expanded?: [number, number];
}

/** 開閉状態からの幅・高さ・角丸 */
export function notchSize(open: boolean, sizes: NotchSizes = {}) {
  const [w, h] = open
    ? (sizes.expanded ?? [360, 168])
    : (sizes.collapsed ?? [168, 36]);
  return { width: w, height: h, borderRadius: open ? 28 : h / 2 };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

interface NotchProps {
  /** 閉じているときの表示（例: 通知の件数） */
  collapsed: ReactNode;
  /** 開いたときの中身 */
  children: ReactNode;
  /** ボタンの読み上げ名 */
  label: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  sizes?: NotchSizes;
  /** fixed: 画面上端 / absolute: 親要素の上端 */
  position?: "fixed" | "absolute";
  className?: string;
}

export function Notch({
  collapsed,
  children,
  label,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  sizes,
  position = "fixed",
  className = "",
}: NotchProps) {
  const reduced = useReducedMotion();
  const [inner, setInner] = useState(defaultOpen);
  const open = openProp ?? inner;
  const setOpen = (v: boolean) => {
    if (openProp === undefined) setInner(v);
    onOpenChange?.(v);
  };
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const setOpenRef = useRef(setOpen);
  setOpenRef.current = setOpen;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node))
        setOpenRef.current(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenRef.current(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const size = notchSize(open, sizes);
  return (
    <div
      ref={rootRef}
      className={[
        position === "fixed" ? "fixed" : "absolute",
        "left-1/2 top-2 z-50 -translate-x-1/2",
        className,
      ].join(" ")}
    >
      <div
        data-state={open ? "open" : "closed"}
        className="overflow-hidden bg-black text-white shadow-2xl"
        style={{
          ...size,
          transition: reduced
            ? undefined
            : "width 420ms cubic-bezier(.32,1.4,.5,1), height 420ms cubic-bezier(.32,1.4,.5,1), border-radius 300ms ease",
        }}
      >
        <button
          ref={btnRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={label}
          onClick={() => setOpen(!open)}
          className="flex h-9 w-full items-center justify-center gap-2 px-4 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400"
        >
          {collapsed}
        </button>
        <div
          id={panelId}
          role="region"
          aria-label={label}
          hidden={!open}
          className="px-4 pb-4"
          style={{
            animation:
              reduced || !open
                ? undefined
                : "notch-fade 260ms ease-out 120ms both",
          }}
        >
          {children}
        </div>
      </div>
      <style>{`@keyframes notch-fade{from{opacity:0;filter:blur(4px)}to{opacity:1;filter:none}}`}</style>
    </div>
  );
}
