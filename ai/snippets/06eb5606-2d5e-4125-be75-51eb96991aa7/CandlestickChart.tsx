/**
 * CandlestickChart — 始値・高値・安値・終値（OHLC）をローソク足で描く株価・相場チャート（ライブラリ不要）
 *
 * 設計参考: Mantine CandlestickChart, TradingView Lightweight Charts
 * - 終値 ≧ 始値は陽線、終値 < 始値は陰線（candleKind）。色だけに頼らないよう陽線は中抜き、陰線は塗りつぶし
 * - ヒゲは高値〜安値、実体は始値〜終値。縦軸は安値の最小〜高値の最大を 1・2・5 刻みの目盛りに
 * - ホバー・タップ、またはグラフにフォーカスして ←→ で足を選ぶと、その日の 4 本値と前日比をツールチップに出す
 * - viewBox で描き幅は親に合わせる。読み上げ用の表（sr-only）を必ず出す
 */

import { KeyboardEvent, useState } from "react";

export interface Candle {
  /** 横軸のラベル（日付など） */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export type CandleKind = "up" | "down";

/** 陽線（終値 ≧ 始値）か陰線か */
export const candleKind = (c: Candle): CandleKind =>
  c.close >= c.open ? "up" : "down";

/** 安値の最小と高値の最大 */
export function priceRange(data: Candle[]): [number, number] {
  if (!data.length) return [0, 1];
  return [
    Math.min(...data.map((d) => d.low)),
    Math.max(...data.map((d) => d.high)),
  ];
}

function ticks(min: number, max: number, target = 5): number[] {
  if (min === max) return [min - 1, min, min + 1];
  const raw = (max - min) / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 1e-9; v += step)
    out.push(Number(v.toPrecision(12)));
  if (out[out.length - 1] < max)
    out.push(Number((out[out.length - 1] + step).toPrecision(12)));
  return out;
}

export interface CandlestickChartProps {
  title: string;
  data: Candle[];
  height?: number;
  upColor?: string;
  downColor?: string;
  formatValue?: (v: number) => string;
  className?: string;
}

const W = 640;
const PAD = { top: 12, right: 12, bottom: 28, left: 56 };

export function CandlestickChart({
  title,
  data,
  height = 300,
  upColor = "#009E73",
  downColor = "#D55E00",
  formatValue = (v) => v.toLocaleString("ja-JP"),
  className = "",
}: CandlestickChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const [lo, hi] = priceRange(data);
  const t = ticks(lo, hi);
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const y = (v: number) =>
    PAD.top + innerH - ((v - t[0]) / (t[t.length - 1] - t[0] || 1)) * innerH;
  const n = data.length;
  const band = innerW / Math.max(1, n);
  const cx = (i: number) => PAD.left + band * i + band / 2;
  const bodyW = Math.max(2, Math.min(18, band * 0.6));
  const every = Math.max(1, Math.ceil((n * 56) / innerW));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.floor((vx - PAD.left) / band);
    setActive(i >= 0 && i < n ? i : null);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (!n) return;
    if (e.key === "ArrowRight")
      setActive((a) => Math.min(n - 1, (a ?? -1) + 1));
    else if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? n) - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(n - 1);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  const a = active !== null ? data[active] : undefined;
  const prev = active !== null && active > 0 ? data[active - 1] : undefined;
  const change = a && prev ? a.close - prev.close : null;
  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">
        {title}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          role="img"
          aria-label={`${title}（ローソク足チャート。←→ で日ごとの値を確認できます）`}
          tabIndex={0}
          onPointerMove={onMove}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          className="block h-auto w-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {t.map((v) => (
            <g key={v}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(v)}
                y2={y(v)}
                stroke="#e2e8f0"
              />
              <text
                x={PAD.left - 6}
                y={y(v)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill="#64748b"
              >
                {formatValue(v)}
              </text>
            </g>
          ))}
          {data.map((d, i) =>
            i % every === 0 ? (
              <text
                key={`l${i}`}
                x={cx(i)}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fill="#64748b"
              >
                {d.date}
              </text>
            ) : null,
          )}
          {active !== null && (
            <rect
              x={PAD.left + band * active}
              y={PAD.top}
              width={band}
              height={innerH}
              fill="#0f172a"
              opacity="0.05"
            />
          )}
          {data.map((d, i) => {
            const kind = candleKind(d);
            const color = kind === "up" ? upColor : downColor;
            const top = y(Math.max(d.open, d.close));
            const h = Math.max(1, Math.abs(y(d.open) - y(d.close)));
            return (
              <g key={i} data-kind={kind}>
                <line
                  x1={cx(i)}
                  x2={cx(i)}
                  y1={y(d.high)}
                  y2={y(d.low)}
                  stroke={color}
                  strokeWidth="1.5"
                />
                <rect
                  x={cx(i) - bodyW / 2}
                  y={top}
                  width={bodyW}
                  height={h}
                  fill={kind === "up" ? "#fff" : color}
                  stroke={color}
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>
        {a && active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 min-w-36 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{
              top: PAD.top,
              left: `${Math.min(72, (cx(active) / W) * 100 + 2)}%`,
            }}
          >
            <p className="mb-1 font-semibold text-slate-900">
              {a.date}
              <span
                className="ml-2 font-normal"
                style={{ color: candleKind(a) === "up" ? upColor : downColor }}
              >
                {candleKind(a) === "up" ? "陽線" : "陰線"}
              </span>
            </p>
            {(
              [
                ["始値", a.open],
                ["高値", a.high],
                ["安値", a.low],
                ["終値", a.close],
              ] as const
            ).map(([k, v]) => (
              <p key={k} className="flex justify-between gap-4 text-slate-700">
                <span>{k}</span>
                <span className="font-medium tabular-nums">
                  {formatValue(v)}
                </span>
              </p>
            ))}
            {change !== null && (
              <p className="mt-1 flex justify-between gap-4 border-t border-slate-100 pt-1 text-slate-700">
                <span>前日比</span>
                <span className="font-medium tabular-nums">
                  {change > 0 ? "+" : change < 0 ? "−" : "±"}
                  {formatValue(Math.abs(change))}
                </span>
              </p>
            )}
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">日付</th>
            <th scope="col">始値</th>
            <th scope="col">高値</th>
            <th scope="col">安値</th>
            <th scope="col">終値</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d, i) => (
            <tr key={i}>
              <th scope="row">{d.date}</th>
              <td>{formatValue(d.open)}</td>
              <td>{formatValue(d.high)}</td>
              <td>{formatValue(d.low)}</td>
              <td>{formatValue(d.close)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
