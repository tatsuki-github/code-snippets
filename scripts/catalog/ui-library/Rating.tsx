/**
 * Rating — 星評価（入力・読み取り専用・半分表示）
 *
 * 設計参考: Material UI Rating, Vuetify v-rating
 * - 入力時は radiogroup + 矢印キー、読み取り専用は role="img" で値を読み上げ
 */

import { KeyboardEvent, useState } from "react";

interface RatingProps {
  value: number;
  onChange?: (value: number) => void;
  max?: number;
  readOnly?: boolean;
  size?: number;
  className?: string;
}

function Star({ fill, size }: { fill: number; size: number }) {
  return (
    <span className="relative inline-block" style={{ width: size, height: size, fontSize: size, lineHeight: 1 }} aria-hidden="true">
      <span className="text-slate-300">★</span>
      <span className="absolute left-0 top-0 overflow-hidden text-amber-400" style={{ width: `${fill * 100}%` }}>
        ★
      </span>
    </span>
  );
}

export function Rating({ value, onChange, max = 5, readOnly, size = 24, className = "" }: RatingProps) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  const stars = Array.from({ length: max }, (_, i) => i + 1);

  if (readOnly || !onChange) {
    return (
      <span role="img" aria-label={`${max}点中 ${value}点`} className={["inline-flex", className].join(" ")}>
        {stars.map((n) => (
          <Star key={n} size={size} fill={Math.min(1, Math.max(0, shown - (n - 1)))} />
        ))}
      </span>
    );
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") onChange?.(Math.min(max, value + 1));
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") onChange?.(Math.max(0, value - 1));
    else return;
    e.preventDefault();
  }

  return (
    <div role="radiogroup" aria-label="評価" onKeyDown={onKeyDown} onMouseLeave={() => setHover(null)} className={["inline-flex", className].join(" ")}>
      {stars.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}点`}
          tabIndex={value === n || (value === 0 && n === 1) ? 0 : -1}
          onClick={() => onChange(value === n ? 0 : n)}
          onMouseEnter={() => setHover(n)}
          className="rounded p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Star size={size} fill={shown >= n ? 1 : 0} />
        </button>
      ))}
    </div>
  );
}
