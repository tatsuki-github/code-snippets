/**
 * Divider — 区切り線（横・縦・ラベル付き）
 *
 * 設計参考: Material UI Divider, shadcn/ui Separator, Vuetify v-divider
 */

import { ReactNode } from "react";

interface DividerProps {
  orientation?: "horizontal" | "vertical";
  children?: ReactNode;
  className?: string;
}

export function Divider({ orientation = "horizontal", children, className = "" }: DividerProps) {
  if (orientation === "vertical") {
    return <div role="separator" aria-orientation="vertical" className={["inline-block h-full min-h-[1em] w-px self-stretch bg-slate-200", className].join(" ")} />;
  }
  if (!children) {
    return <hr className={["border-0 border-t border-slate-200", className].join(" ")} />;
  }
  return (
    <div role="separator" className={["flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-slate-400", className].join(" ")}>
      <span className="h-px flex-1 bg-slate-200" />
      {children}
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}
