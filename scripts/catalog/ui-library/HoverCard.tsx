/**
 * HoverCard — ホバー／フォーカスで開くプレビューカード
 *
 * 設計参考: shadcn/ui HoverCard, Material UI Popper(ホバー用途)
 * - 開く・閉じるに遅延を設け、カード上にカーソルが移ると閉じない
 * - キーボードのフォーカスでも開く（トリガーを子要素に渡す）
 */

import { ReactNode, useEffect, useRef, useState } from "react";

interface HoverCardProps {
  trigger: ReactNode;
  children: ReactNode;
  openDelay?: number;
  closeDelay?: number;
  side?: "top" | "bottom";
  className?: string;
}

export function HoverCard({ trigger, children, openDelay = 250, closeDelay = 150, side = "bottom", className = "w-64" }: HoverCardProps) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const schedule = (next: boolean) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), next ? openDelay : closeDelay);
  };

  return (
    <span className="relative inline-block" onMouseEnter={() => schedule(true)} onMouseLeave={() => schedule(false)} onFocus={() => schedule(true)} onBlur={() => schedule(false)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      {trigger}
      {open && (
        <div role="tooltip" className={["absolute left-0 z-30 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-lg", side === "bottom" ? "top-full mt-2" : "bottom-full mb-2", className].join(" ")}>
          {children}
        </div>
      )}
    </span>
  );
}
