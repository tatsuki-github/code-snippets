/**
 * Fab — フローティングアクションボタン（拡張 FAB 対応）
 *
 * 設計参考: Material UI Fab, Vuetify v-btn(fab)
 * - fixed 配置はクラスで指定（position 未指定ならインライン表示）
 * - extended + label でテキスト付きの拡張 FAB
 */

import { ButtonHTMLAttributes, ReactNode } from "react";

type Position = "bottom-right" | "bottom-left" | "bottom-center" | "inline";

interface FabProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: ReactNode;
  label?: string;
  extended?: boolean;
  position?: Position;
  size?: "sm" | "md" | "lg";
}

const positions: Record<Position, string> = {
  "bottom-right": "fixed bottom-6 right-6",
  "bottom-left": "fixed bottom-6 left-6",
  "bottom-center": "fixed bottom-6 left-1/2 -translate-x-1/2",
  inline: "",
};
const sizes = { sm: "h-10 min-w-10 text-lg", md: "h-14 min-w-14 text-2xl", lg: "h-16 min-w-16 text-3xl" };

export function Fab({ icon, label, extended = false, position = "inline", size = "md", className = "", ...props }: FabProps) {
  return (
    <button
      type="button"
      aria-label={extended ? undefined : label}
      {...props}
      className={[
        "z-40 inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 text-white shadow-lg transition hover:bg-blue-700 hover:shadow-xl active:scale-95",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50",
        sizes[size],
        extended ? "px-5" : "",
        positions[position],
        className,
      ].join(" ")}
    >
      <span aria-hidden="true">{icon}</span>
      {extended && label && <span className="text-sm font-semibold">{label}</span>}
    </button>
  );
}
