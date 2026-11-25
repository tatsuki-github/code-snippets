/**
 * Chart — 棒グラフ・折れ線グラフ・ドーナツグラフ（ホバーで値表示・凡例で系列の表示切替。ライブラリ不要）
 *
 * 設計参考: shadcn/ui Chart, Material UI X Charts, Recharts
 * - BarChart（縦棒・積み上げ）/ LineChart（折れ線・面）/ DonutChart。SVG で描き、幅は親に合わせる（ResizeObserver）
 * - ホバー・タップ・←→ キーで横軸の位置を選ぶと、その位置の全系列の値をツールチップに出す
 * - 凡例ボタンで系列を隠す・戻す（aria-pressed）。null は欠損として線を途切れさせる
 * - 目盛りは 1・2・5 の切りのよい間隔。色は色覚の違いで区別しやすい Okabe-Ito 系
 * - 読み上げ用に同じデータの表（sr-only の table）を必ず出す。グラフ自体は role="img" + 説明
 */

import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";

export interface ChartSeries {
  name: string;
  values: (number | null)[];
  color?: string;
}

export const PALETTE = ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#8C6D00", "#000000"];

/** min〜max を含む切りのよい目盛り（1・2・5 × 10^n 刻み） */
export function niceTicks(min: number, max: number, target = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    if (min === 0) return [0, 1];
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  const raw = (max - min) / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  if (out[out.length - 1] < max) out.push(Number((out[out.length - 1] + step).toPrecision(12)));
  return out;
}

function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => el.clientWidth > 0 && setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

interface XYChartProps {
  labels: string[];
  series: ChartSeries[];
  title: string;
  height?: number;
  formatValue?: (v: number) => string;
  className?: string;
}

const defaultFormat = (v: number) => v.toLocaleString("ja-JP");
const PAD = { top: 12, right: 12, bottom: 28, left: 52 };

function XYChart({ kind, labels, series, title, height = 260, formatValue = defaultFormat, stacked = false, area = false, className = "" }: XYChartProps & { kind: "bar" | "line"; stacked?: boolean; area?: boolean }) {
  const id = useId();
  const { ref, width } = useWidth(600);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [active, setActive] = useState<number | null>(null);
  const colored = series.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] }));
  const shown = colored.filter((s) => !hidden.has(s.name));
  const n = labels.length;
  const innerW = Math.max(10, width - PAD.left - PAD.right);
  const innerH = Math.max(10, height - PAD.top - PAD.bottom);

  const ticks = (() => {
    const vals: number[] = [0];
    if (kind === "bar" && stacked)
      for (let i = 0; i < n; i++) {
        vals.push(shown.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0));
        vals.push(shown.reduce((a, s) => a + Math.min(0, s.values[i] ?? 0), 0));
      }
    else shown.forEach((s) => s.values.forEach((v) => v !== null && vals.push(v)));
    return niceTicks(Math.min(...vals), Math.max(...vals));
  })();
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const y = (v: number) => PAD.top + innerH - ((v - lo) / (hi - lo || 1)) * innerH;
  const band = innerW / Math.max(1, n);
  const cx = (i: number) => PAD.left + band * i + band / 2;
  const every = Math.max(1, Math.ceil((n * 56) / innerW)); // ラベルが重ならない間引き

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - rect.left - PAD.left) / band);
    setActive(i >= 0 && i < n ? i : null);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowRight") setActive((a) => Math.min(n - 1, (a ?? -1) + 1));
    else if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? n) - 1));
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  return (
    <figure className={["w-full", className].join(" ")}>
      <figcaption className="mb-2 text-sm font-semibold text-slate-800">{title}</figcaption>
      <div ref={ref} className="relative">
        <svg
          width={width}
          height={height}
          role="img"
          aria-labelledby={`${id}-desc`}
          tabIndex={0}
          onPointerMove={onMove}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          className="block outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <desc id={`${id}-desc`}>{`${title}（${kind === "bar" ? "棒グラフ" : "折れ線グラフ"}。←→ で値を確認できます）`}</desc>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#94a3b8" : "#e2e8f0"} />
              <text x={PAD.left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="#64748b">
                {formatValue(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            i % every === 0 ? (
              <text key={i} x={cx(i)} y={height - 8} textAnchor="middle" fontSize="11" fill="#64748b">
                {l}
              </text>
            ) : null
          )}
          {active !== null && <rect x={PAD.left + band * active} y={PAD.top} width={band} height={innerH} fill="#0f172a" opacity="0.05" />}
          {kind === "bar"
            ? labels.map((_, i) => {
                let pos = 0;
                let neg = 0;
                const w = stacked ? band * 0.6 : (band * 0.8) / Math.max(1, shown.length);
                return shown.map((s, k) => {
                  const v = s.values[i];
                  if (v === null || v === undefined) return null;
                  const base = stacked ? (v >= 0 ? pos : neg) : 0;
                  if (stacked && v >= 0) pos += v;
                  else if (stacked) neg += v;
                  const top = y(Math.max(base, base + v));
                  const h = Math.abs(y(base) - y(base + v));
                  const x = stacked ? cx(i) - w / 2 : PAD.left + band * i + band * 0.1 + w * k;
                  return <rect key={s.name} x={x} y={top} width={Math.max(1, w - 1)} height={h} fill={s.color} rx={2} />;
                });
              })
            : shown.map((s) => {
                // null で途切れる区間ごとに点をまとめる
                const segs: [number, number][][] = [];
                let cur: [number, number][] = [];
                s.values.forEach((v, i) => {
                  if (v === null) {
                    if (cur.length) segs.push(cur);
                    cur = [];
                  } else cur.push([cx(i), y(v)]);
                });
                if (cur.length) segs.push(cur);
                const line = (pts: [number, number][]) => pts.map(([px, py], j) => `${j ? "L" : "M"}${px} ${py}`).join("");
                const baseY = y(Math.max(lo, 0));
                return (
                  <g key={s.name}>
                    {area && segs.map((pts, j) => <path key={`a${j}`} d={`${line(pts)}L${pts[pts.length - 1][0]} ${baseY}L${pts[0][0]} ${baseY}Z`} fill={s.color} opacity="0.15" />)}
                    {segs.map((pts, j) =>
                      pts.length === 1 ? <circle key={j} cx={pts[0][0]} cy={pts[0][1]} r="2.5" fill={s.color} /> : <path key={j} d={line(pts)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
                    )}
                    {active !== null && s.values[active] !== null && s.values[active] !== undefined && <circle cx={cx(active)} cy={y(s.values[active] as number)} r="4" fill="#fff" stroke={s.color} strokeWidth="2" />}
                  </g>
                );
              })}
        </svg>
        {active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 min-w-32 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{ top: PAD.top, left: Math.min(Math.max(0, cx(active) + 12), Math.max(0, width - 160)) }}
          >
            <p className="mb-1 font-semibold text-slate-900">{labels[active]}</p>
            {shown.map((s) => (
              <p key={s.name} className="flex items-center justify-between gap-3 text-slate-700">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                  {s.name}
                </span>
                <span className="font-medium tabular-nums">{s.values[active] === null || s.values[active] === undefined ? "—" : formatValue(s.values[active] as number)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <Legend items={colored} hidden={hidden} onToggle={(name) => setHidden((h) => toggle(h, name))} />
      <DataTable title={title} labels={labels} series={colored} formatValue={formatValue} />
    </figure>
  );
}

const toggle = (set: Set<string>, v: string) => {
  const next = new Set(set);
  if (next.has(v)) next.delete(v);
  else next.add(v);
  return next;
};

function Legend({ items, hidden, onToggle }: { items: { name: string; color: string }[]; hidden: Set<string>; onToggle: (name: string) => void }) {
  if (items.length < 2) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {items.map((s) => (
        <button key={s.name} type="button" aria-pressed={!hidden.has(s.name)} onClick={() => onToggle(s.name)} className={["flex items-center gap-1.5 rounded px-2 py-0.5 text-xs hover:bg-slate-100", hidden.has(s.name) ? "text-slate-400 line-through" : "text-slate-700"].join(" ")}>
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: hidden.has(s.name) ? "#cbd5e1" : s.color }} />
          {s.name}
        </button>
      ))}
    </div>
  );
}

function DataTable({ title, labels, series, formatValue }: { title: string; labels: string[]; series: ChartSeries[]; formatValue: (v: number) => string }) {
  return (
    <table className="sr-only">
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">項目</th>
          {series.map((s) => (
            <th key={s.name} scope="col">
              {s.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {labels.map((l, i) => (
          <tr key={i}>
            <th scope="row">{l}</th>
            {series.map((s) => (
              <td key={s.name}>{s.values[i] === null || s.values[i] === undefined ? "—" : formatValue(s.values[i] as number)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function BarChart(props: XYChartProps & { stacked?: boolean }) {
  return <XYChart kind="bar" {...props} />;
}

export function LineChart(props: XYChartProps & { area?: boolean }) {
  return <XYChart kind="line" {...props} />;
}

interface DonutChartProps {
  title: string;
  slices: { label: string; value: number; color?: string }[];
  size?: number;
  formatValue?: (v: number) => string;
  /** 中央に出す文字（既定は合計） */
  centerLabel?: string;
  className?: string;
}

/** 各スライスの開始・終了角（ラジアン、12 時の位置から時計回り）。負・0 の値は除く */
export function donutAngles(values: number[]): { start: number; end: number; ratio: number }[] {
  const total = values.reduce((a, v) => a + Math.max(0, v), 0);
  let acc = 0;
  return values.map((v) => {
    const ratio = total > 0 ? Math.max(0, v) / total : 0;
    const start = acc * Math.PI * 2;
    acc += ratio;
    return { start, end: acc * Math.PI * 2, ratio };
  });
}

export function DonutChart({ title, slices, size = 200, formatValue = defaultFormat, centerLabel, className = "" }: DonutChartProps) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const colored = slices.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] }));
  const angles = donutAngles(slices.map((s) => s.value));
  const total = slices.reduce((a, s) => a + Math.max(0, s.value), 0);
  const r = size / 2;
  const inner = r * 0.6;
  const pt = (a: number, rad: number) => [r + rad * Math.sin(a), r - rad * Math.cos(a)];
  const arc = (start: number, end: number) => {
    const e = Math.min(end, start + Math.PI * 2 - 1e-4); // 100% のときも描けるように
    const large = e - start > Math.PI ? 1 : 0;
    const [x1, y1] = pt(start, r);
    const [x2, y2] = pt(e, r);
    const [x3, y3] = pt(e, inner);
    const [x4, y4] = pt(start, inner);
    return `M${x1} ${y1}A${r} ${r} 0 ${large} 1 ${x2} ${y2}L${x3} ${y3}A${inner} ${inner} 0 ${large} 0 ${x4} ${y4}Z`;
  };
  const focus = active !== null ? colored[active] : null;
  return (
    <figure className={["inline-flex flex-col items-center gap-3 sm:flex-row sm:items-center", className].join(" ")}>
      <figcaption className="sr-only">{title}</figcaption>
      <svg width={size} height={size} role="img" aria-labelledby={`${id}-d`}>
        <desc id={`${id}-d`}>{`${title}（ドーナツグラフ）`}</desc>
        {angles.map((a, i) =>
          a.ratio > 0 ? <path key={i} d={arc(a.start, a.end)} fill={colored[i].color} opacity={active === null || active === i ? 1 : 0.35} onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} /> : null
        )}
        <text x={r} y={r - 6} textAnchor="middle" fontSize="12" fill="#64748b">
          {focus ? focus.label : (centerLabel ?? "合計")}
        </text>
        <text x={r} y={r + 14} textAnchor="middle" fontSize="16" fontWeight="600" fill="#0f172a">
          {focus ? `${formatValue(focus.value)}（${Math.round(angles[active!].ratio * 100)}%）` : formatValue(total)}
        </text>
      </svg>
      <ul className="space-y-1 text-xs">
        {colored.map((s, i) => (
          <li key={s.label}>
            <button type="button" onFocus={() => setActive(i)} onBlur={() => setActive(null)} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} className="flex items-center gap-2 rounded px-1 text-slate-700 hover:bg-slate-50">
              <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
              <span className="tabular-nums text-slate-500">
                {formatValue(s.value)}（{Math.round(angles[i].ratio * 100)}%）
              </span>
            </button>
          </li>
        ))}
      </ul>
    </figure>
  );
}
