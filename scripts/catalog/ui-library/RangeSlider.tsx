/**
 * RangeSlider — つまみ 2 つで範囲を選ぶデュアルスライダー
 *
 * 設計参考: Material UI Slider(range), Vuetify v-range-slider
 * - 2 つのネイティブ range を重ね、最小幅（minGap）を保つ。キーボード・タッチはブラウザ任せ
 */

import { useId } from "react";

interface RangeSliderProps {
  value: [number, number];
  onChange: (value: [number, number]) => void;
  min?: number;
  max?: number;
  step?: number;
  minGap?: number;
  label?: string;
  formatValue?: (n: number) => string;
  className?: string;
}

const thumb =
  "pointer-events-none absolute inset-0 h-2 w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-blue-600 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-blue-600 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow";

export function RangeSlider({ value, onChange, min = 0, max = 100, step = 1, minGap = 0, label, formatValue = String, className = "" }: RangeSliderProps) {
  const id = useId();
  const [lo, hi] = value;
  const pct = (n: number) => ((n - min) / (max - min || 1)) * 100;

  return (
    <div className={className}>
      <div className="mb-3 flex items-center justify-between text-sm">
        {label && <span id={id} className="font-medium text-slate-900">{label}</span>}
        <span className="tabular-nums text-slate-500">
          {formatValue(lo)} – {formatValue(hi)}
        </span>
      </div>
      <div className="relative h-5">
        <div className="absolute inset-x-0 top-1.5 h-2 rounded-full bg-slate-200" />
        <div className="absolute top-1.5 h-2 rounded-full bg-blue-600" style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }} />
        <div className="absolute inset-x-0 top-1.5">
          <input type="range" aria-labelledby={id} aria-label={label ? undefined : "最小値"} min={min} max={max} step={step} value={lo} onChange={(e) => onChange([Math.min(Number(e.target.value), hi - minGap), hi])} style={{ zIndex: lo > (min + max) / 2 ? 2 : undefined }} className={thumb} />
          <input type="range" aria-labelledby={id} aria-label={label ? undefined : "最大値"} min={min} max={max} step={step} value={hi} onChange={(e) => onChange([lo, Math.max(Number(e.target.value), lo + minGap)])} className={thumb} />
        </div>
      </div>
    </div>
  );
}
