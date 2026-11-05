/**
 * RadioGroup — 矢印キーで移動できるラジオグループ（縦・横、説明文付き）
 *
 * 設計参考: shadcn/ui RadioGroup, Vuetify v-radio-group
 * - role="radiogroup" + ネイティブ radio でフォーム送信に対応
 */

import { ReactNode, useId } from "react";

export interface RadioOption {
  value: string;
  label: ReactNode;
  description?: string;
  disabled?: boolean;
}

interface RadioGroupProps {
  value: string;
  onChange: (value: string) => void;
  options: RadioOption[];
  name?: string;
  legend?: string;
  orientation?: "vertical" | "horizontal";
  className?: string;
}

export function RadioGroup({
  value,
  onChange,
  options,
  name,
  legend,
  orientation = "vertical",
  className = "",
}: RadioGroupProps) {
  const autoName = useId();
  const groupName = name ?? autoName;

  return (
    <fieldset className={className}>
      {legend && <legend className="mb-2 text-sm font-medium text-slate-900">{legend}</legend>}
      <div
        role="radiogroup"
        className={orientation === "horizontal" ? "flex flex-wrap gap-x-6 gap-y-2" : "space-y-2"}
      >
        {options.map((opt) => {
          const id = `${groupName}-${opt.value}`;
          return (
            <div key={opt.value} className="flex items-start gap-3">
              <input
                id={id}
                type="radio"
                name={groupName}
                value={opt.value}
                checked={value === opt.value}
                disabled={opt.disabled}
                onChange={() => onChange(opt.value)}
                className="mt-0.5 h-4 w-4 cursor-pointer border-slate-300 text-blue-600 focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <label htmlFor={id} className="cursor-pointer select-none text-sm">
                <span className="block font-medium text-slate-900">{opt.label}</span>
                {opt.description && <span className="block text-slate-500">{opt.description}</span>}
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
