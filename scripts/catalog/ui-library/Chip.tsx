/**
 * Chip — フィルター・選択・削除ができる小さなラベル
 *
 * 設計参考: Material UI Chip, Vuetify v-chip, shadcn/ui Badge
 * - onClick で選択可能（aria-pressed）、onDelete で × を表示
 */

import { ReactNode } from "react";

type Tone = "slate" | "blue" | "green" | "red" | "amber";

interface ChipProps {
  children: ReactNode;
  tone?: Tone;
  selected?: boolean;
  icon?: ReactNode;
  onClick?: () => void;
  onDelete?: () => void;
  disabled?: boolean;
  className?: string;
}

const tones: Record<Tone, { base: string; selected: string }> = {
  slate: { base: "bg-slate-100 text-slate-700", selected: "bg-slate-700 text-white" },
  blue: { base: "bg-blue-50 text-blue-700", selected: "bg-blue-600 text-white" },
  green: { base: "bg-emerald-50 text-emerald-700", selected: "bg-emerald-600 text-white" },
  red: { base: "bg-red-50 text-red-700", selected: "bg-red-600 text-white" },
  amber: { base: "bg-amber-50 text-amber-800", selected: "bg-amber-500 text-white" },
};

export function Chip({ children, tone = "slate", selected = false, icon, onClick, onDelete, disabled, className = "" }: ChipProps) {
  const classes = ["inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors", selected ? tones[tone].selected : tones[tone].base, disabled ? "opacity-50" : "", className].join(" ");
  const inner = (
    <>
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
    </>
  );

  return (
    <span className={classes}>
      {onClick ? (
        <button type="button" aria-pressed={selected} disabled={disabled} onClick={onClick} className="inline-flex items-center gap-1.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
          {inner}
        </button>
      ) : (
        inner
      )}
      {onDelete && (
        <button type="button" aria-label="削除" disabled={disabled} onClick={onDelete} className="-mr-1 rounded-full px-1 opacity-60 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
          ×
        </button>
      )}
    </span>
  );
}
