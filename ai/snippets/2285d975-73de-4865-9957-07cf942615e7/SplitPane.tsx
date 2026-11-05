/**
 * SplitPane — ドラッグ・キーボードで幅を調整できる 2 ペイン分割
 *
 * 設計参考: shadcn/ui Resizable, Vuetify 系スプリッターレイアウト
 * - separator に role="separator" と aria-valuenow（左ペインの %）。←→ で 2% ずつ、Shift で 10%
 * - 縦分割（direction="vertical"）にも対応
 */

import { ReactNode, PointerEvent as ReactPointerEvent, KeyboardEvent, useRef, useState } from "react";

interface SplitPaneProps {
  first: ReactNode;
  second: ReactNode;
  direction?: "horizontal" | "vertical";
  defaultSize?: number;
  min?: number;
  max?: number;
  className?: string;
}

export function SplitPane({ first, second, direction = "horizontal", defaultSize = 40, min = 15, max = 85, className = "" }: SplitPaneProps) {
  const [size, setSize] = useState(defaultSize);
  const rootRef = useRef<HTMLDivElement>(null);
  const horizontal = direction === "horizontal";
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  function onPointerDown(e: ReactPointerEvent) {
    e.preventDefault();
    const el = rootRef.current;
    if (!el) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const pos = horizontal ? (ev.clientX - rect.left) / rect.width : (ev.clientY - rect.top) / rect.height;
      setSize(clamp(pos * 100));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 2;
    const dec = horizontal ? "ArrowLeft" : "ArrowUp";
    const inc = horizontal ? "ArrowRight" : "ArrowDown";
    if (e.key === dec) setSize((s) => clamp(s - step));
    else if (e.key === inc) setSize((s) => clamp(s + step));
    else if (e.key === "Home") setSize(min);
    else if (e.key === "End") setSize(max);
    else return;
    e.preventDefault();
  }

  return (
    <div ref={rootRef} className={["flex overflow-hidden", horizontal ? "flex-row" : "flex-col", className].join(" ")}>
      <div className="min-h-0 min-w-0 overflow-auto" style={{ flexBasis: `${size}%`, flexGrow: 0, flexShrink: 0 }}>
        {first}
      </div>
      <div
        role="separator"
        aria-orientation={horizontal ? "vertical" : "horizontal"}
        aria-valuenow={Math.round(size)}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        className={["shrink-0 touch-none bg-slate-200 transition-colors hover:bg-blue-400 focus:bg-blue-500 focus:outline-none", horizontal ? "w-1.5 cursor-col-resize" : "h-1.5 cursor-row-resize"].join(" ")}
      />
      <div className="min-h-0 min-w-0 flex-1 overflow-auto">{second}</div>
    </div>
  );
}
