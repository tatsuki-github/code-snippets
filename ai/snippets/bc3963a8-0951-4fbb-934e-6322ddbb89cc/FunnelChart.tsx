/**
 * FunnelChart — 段階ごとの件数が減っていく様子を台形の積み重ねで描くファネル（漏斗）チャート（ライブラリ不要）
 *
 * 設計参考: Mantine FunnelChart, Recharts FunnelChart
 * - 各段の幅は件数に比例（最大の段を全幅に）。上の段の下辺と次の段の上辺をつないで漏斗の形にする
 * - 段の右に「件数・最初の段からの通過率・前の段からの通過率」を出す（funnelRates）
 * - 段にホバーすると強調。グラフにフォーカスして ↑↓ で段を選ぶと、その段の数値を読み上げる（aria-live）
 * - 色を使わなくても読めるよう、数値はすべて文字でも出す。読み上げ用の表（sr-only）付き
 */

import { KeyboardEvent, useState } from "react";

export interface FunnelStage {
  label: string;
  value: number;
  color?: string;
}

export interface FunnelRate {
  value: number;
  /** 最初の段に対する割合（0〜1） */
  ofFirst: number;
  /** 前の段に対する割合（0〜1、最初の段は 1） */
  ofPrev: number;
}

const PALETTE = [
  "#0072B2",
  "#56B4E9",
  "#009E73",
  "#E69F00",
  "#D55E00",
  "#CC79A7",
  "#8C6D00",
  "#000000",
];
const defaultFormat = (v: number) => v.toLocaleString("ja-JP");

/** 段ごとの通過率。0 で割るときは 0 */
export function funnelRates(values: number[]): FunnelRate[] {
  const first = values[0] ?? 0;
  return values.map((v, i) => {
    const prev = i === 0 ? v : values[i - 1];
    return {
      value: v,
      ofFirst: first > 0 ? v / first : 0,
      ofPrev: i === 0 ? 1 : prev > 0 ? v / prev : 0,
    };
  });
}

export const formatRate = (r: number) =>
  `${(Math.round(r * 1000) / 10).toLocaleString("ja-JP")}%`;

export interface FunnelChartProps {
  title: string;
  stages: FunnelStage[];
  formatValue?: (v: number) => string;
  /** 1 段の高さ（px） */
  stageHeight?: number;
  className?: string;
}

const W = 600;
const FUNNEL_W = 360;

export function FunnelChart({
  title,
  stages,
  formatValue = defaultFormat,
  stageHeight = 52,
  className = "",
}: FunnelChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const rates = funnelRates(stages.map((s) => s.value));
  const max = Math.max(1, ...stages.map((s) => s.value));
  const height = stages.length * stageHeight;
  const cx = FUNNEL_W / 2;
  const half = (v: number) => (Math.max(0, v) / max) * (FUNNEL_W / 2 - 4);

  function onKeyDown(e: KeyboardEvent) {
    const n = stages.length;
    if (!n) return;
    if (e.key === "ArrowDown") setActive((a) => Math.min(n - 1, (a ?? -1) + 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(0, (a ?? n) - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(n - 1);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-label={`${title}（ファネルチャート、${stages.length} 段。↑↓ で段ごとの値を確認できます）`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        className="block h-auto w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {stages.map((s, i) => {
          const top = half(s.value);
          const bottom = half(stages[i + 1]?.value ?? s.value * 0.85);
          const y0 = i * stageHeight + 2;
          const y1 = (i + 1) * stageHeight - 2;
          const color = s.color ?? PALETTE[i % PALETTE.length];
          const on = active === i;
          return (
            <g
              key={s.label}
              data-active={on || undefined}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
            >
              <polygon
                points={`${cx - top},${y0} ${cx + top},${y0} ${cx + bottom},${y1} ${cx - bottom},${y1}`}
                fill={color}
                opacity={active === null || on ? 1 : 0.45}
                stroke={on ? "#0f172a" : "none"}
                strokeWidth="2"
              />
              <text
                x={cx}
                y={(y0 + y1) / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="13"
                fontWeight="600"
                fill="#fff"
                stroke="#0f172a"
                strokeOpacity="0.25"
                strokeWidth="2"
                paintOrder="stroke"
              >
                {formatValue(s.value)}
              </text>
              <text
                x={FUNNEL_W + 16}
                y={(y0 + y1) / 2 - 8}
                fontSize="13"
                fontWeight="600"
                fill="#0f172a"
                dominantBaseline="middle"
              >
                {s.label}
              </text>
              <text
                x={FUNNEL_W + 16}
                y={(y0 + y1) / 2 + 10}
                fontSize="11"
                fill="#64748b"
                dominantBaseline="middle"
              >
                {i === 0
                  ? "100%"
                  : `全体の ${formatRate(rates[i].ofFirst)} ・ 前段から ${formatRate(rates[i].ofPrev)}`}
              </text>
            </g>
          );
        })}
      </svg>
      <p role="status" className="sr-only">
        {active !== null && stages[active]
          ? `${stages[active].label}: ${formatValue(stages[active].value)}、最初から ${formatRate(rates[active].ofFirst)}、前の段から ${formatRate(rates[active].ofPrev)}`
          : ""}
      </p>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">段階</th>
            <th scope="col">件数</th>
            <th scope="col">最初からの通過率</th>
            <th scope="col">前段からの通過率</th>
          </tr>
        </thead>
        <tbody>
          {stages.map((s, i) => (
            <tr key={s.label}>
              <th scope="row">{s.label}</th>
              <td>{formatValue(s.value)}</td>
              <td>{formatRate(rates[i].ofFirst)}</td>
              <td>{formatRate(rates[i].ofPrev)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
