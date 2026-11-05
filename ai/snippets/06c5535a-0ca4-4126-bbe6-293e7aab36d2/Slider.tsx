/**
 * Slider — 値表示付きレンジスライダー
 *
 * 設計参考: Material UI Slider, shadcn/ui Slider
 * - ネイティブ range を使い、キーボード・タッチ操作をブラウザに任せる
 * - 進捗部分は CSS 変数 --fill でグラデーション表示
 */

import { CSSProperties, useId } from "react";

interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  showValue?: boolean;
  formatValue?: (value: number) => string;
  disabled?: boolean;
  className?: string;
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  showValue = true,
  formatValue = String,
  disabled,
  className = "",
}: SliderProps) {
  const id = useId();
  const percent = max === min ? 0 : ((value - min) / (max - min)) * 100;
  const style = { "--fill": `${percent}%` } as CSSProperties;

  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="mb-2 flex items-center justify-between text-sm">
          {label && (
            <label htmlFor={id} className="font-medium text-slate-900">
              {label}
            </label>
          )}
          {showValue && <span className="tabular-nums text-slate-500">{formatValue(value)}</span>}
        </div>
      )}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          ...style,
          background: `linear-gradient(to right, #2563eb var(--fill), #e2e8f0 var(--fill))`,
        }}
        className="h-2 w-full cursor-pointer appearance-none rounded-full accent-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      />
    </div>
  );
}
