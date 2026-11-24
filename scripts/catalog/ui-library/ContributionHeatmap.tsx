/**
 * ContributionHeatmap — 日ごとの件数をカレンダー状の濃淡で表示する（活動量・出勤・問い合わせ件数・学習記録）
 *
 * 設計参考: GitHub の Contribution graph, cal-heatmap
 * - 終了日から weeks 週ぶんを、列 = 週・行 = 曜日で並べる。月の変わり目の列に月ラベル
 * - 濃さは 5 段階。既定のしきい値は「件数が 1 以上の日」の 25 / 50 / 75 パーセンタイル（外れ値に引っ張られにくい）
 * - 各マスに「n月n日: n 件」の aria-label と title。合計・最大・活動日数の要約を文章でも出す
 * - 日付は "YYYY-MM-DD"（ローカル日付）で受け取り、内部は UTC の日単位で計算する
 */

import { useMemo } from "react";

export interface DayCount {
  date: string;
  count: number;
}

const DAY = 86_400_000;
const toDay = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) / DAY;
const fromDay = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);

/** 1 以上の件数の 25/50/75 パーセンタイルを、段階 1〜3 と 4 の境目として返す */
export function defaultThresholds(counts: number[]): [number, number, number] {
  const xs = counts.filter((c) => c > 0).sort((a, b) => a - b);
  if (xs.length === 0) return [1, 2, 3];
  const q = (p: number) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))]!;
  const a = q(0.25);
  const b = Math.max(q(0.5), a + 1);
  const c = Math.max(q(0.75), b + 1);
  return [a, b, c];
}

/** 0 = なし、1〜4 = 濃さ */
export function levelOf(count: number, [a, b, c]: [number, number, number]): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count <= a) return 1;
  if (count <= b) return 2;
  if (count <= c) return 3;
  return 4;
}

/** 週の列（各列 7 日、日曜始まり）を作る。範囲外の日は null */
export function buildWeeks(end: string, weeks: number): (string | null)[][] {
  const endDay = toDay(end);
  const endDow = new Date(endDay * DAY).getUTCDay();
  const lastSaturday = endDay + (6 - endDow);
  const first = lastSaturday - weeks * 7 + 1;
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const day = first + w * 7 + d;
    return day > endDay ? null : fromDay(day);
  }));
}

const COLORS = ["bg-slate-100", "bg-emerald-200", "bg-emerald-400", "bg-emerald-600", "bg-emerald-800"];
const DOW = ["日", "月", "火", "水", "木", "金", "土"];

interface ContributionHeatmapProps {
  data: DayCount[];
  /** 最終日（既定は data の最も新しい日） */
  end?: string;
  weeks?: number;
  thresholds?: [number, number, number];
  unit?: string;
  onSelect?: (date: string, count: number) => void;
  className?: string;
}

export function ContributionHeatmap({ data, end, weeks = 53, thresholds, unit = "件", onSelect, className = "" }: ContributionHeatmapProps) {
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of data) m.set(d.date, (m.get(d.date) ?? 0) + d.count);
    return m;
  }, [data]);
  const last = end ?? ([...counts.keys()].sort().pop() ?? "1970-01-01");
  const grid = useMemo(() => buildWeeks(last, weeks), [last, weeks]);
  const inRange = grid.flat().filter((d): d is string => !!d);
  const values = inRange.map((d) => counts.get(d) ?? 0);
  const th = thresholds ?? defaultThresholds(values);
  const total = values.reduce((a, b) => a + b, 0);
  const active = values.filter((v) => v > 0).length;
  const max = Math.max(0, ...values);

  return (
    <figure className={`inline-block max-w-full ${className}`}>
      <div className="overflow-x-auto">
        <div className="inline-grid gap-[3px]" style={{ gridTemplateColumns: `auto repeat(${grid.length}, 11px)` }}>
          <span />
          {grid.map((week, w) => {
            const firstDay = week.find((d) => d && d.endsWith("-01")) ?? (w === 0 ? week.find(Boolean) : null);
            return (
              <span key={w} className="h-4 whitespace-nowrap text-[10px] leading-4 text-slate-500">
                {firstDay ? `${Number(firstDay.slice(5, 7))}月` : ""}
              </span>
            );
          })}
          {DOW.map((dow, d) => (
            <div key={dow} className="contents">
              <span className="pr-1 text-right text-[10px] leading-[11px] text-slate-500">{d % 2 === 1 ? dow : ""}</span>
              {grid.map((week, w) => {
                const date = week[d];
                if (!date) return <span key={w} />;
                const count = counts.get(date) ?? 0;
                const text = `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日: ${count} ${unit}`;
                const cls = `h-[11px] w-[11px] rounded-sm ${COLORS[levelOf(count, th)]}`;
                return onSelect ? (
                  <button key={w} type="button" aria-label={text} title={text} onClick={() => onSelect(date, count)} className={`${cls} focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`} />
                ) : (
                  <span key={w} role="img" aria-label={text} title={text} className={cls} />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          合計 {total.toLocaleString()} {unit}・活動 {active} 日・最多 {max} {unit}/日
        </span>
        <span className="flex items-center gap-1" aria-hidden>
          少
          {COLORS.map((c) => (
            <span key={c} className={`h-[11px] w-[11px] rounded-sm ${c}`} />
          ))}
          多
        </span>
      </figcaption>
    </figure>
  );
}
