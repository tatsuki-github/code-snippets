/**
 * Switch — role="switch" のトグルスイッチ（ラベル・サイズ対応）
 *
 * 設計参考: shadcn/ui Switch, Material UI Switch
 * - 即時反映する設定に使う（確定ボタンが必要な項目は Checkbox を使う）
 */

import { ReactNode } from "react";

type Size = "sm" | "md";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  description?: string;
  size?: Size;
  disabled?: boolean;
  id?: string;
}

const track: Record<Size, string> = { sm: "h-5 w-9", md: "h-6 w-11" };
const thumb: Record<Size, { base: string; on: string }> = {
  sm: { base: "h-4 w-4", on: "translate-x-4" },
  md: { base: "h-5 w-5", on: "translate-x-5" },
};

export function Switch({ checked, onChange, label, description, size = "md", disabled, id }: SwitchProps) {
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={[
          "relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors duration-150",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-50",
          track[size],
          checked ? "bg-blue-600" : "bg-slate-300",
        ].join(" ")}
      >
        <span
          aria-hidden="true"
          className={[
            "inline-block rounded-full bg-white shadow transition-transform duration-150",
            thumb[size].base,
            checked ? thumb[size].on : "translate-x-0",
          ].join(" ")}
        />
      </button>
      {(label || description) && (
        <div className="text-sm">
          {label && <div className="font-medium text-slate-900">{label}</div>}
          {description && <div className="text-slate-500">{description}</div>}
        </div>
      )}
    </div>
  );
}
