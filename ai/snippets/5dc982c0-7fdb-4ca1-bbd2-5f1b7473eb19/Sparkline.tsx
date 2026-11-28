/**
 * Sparkline — 表やカードの中に置く、軸のない小さな推移グラフ（線・面。ライブラリ不要）
 *
 * 設計参考: Mantine Sparkline, Material UI X SparkLineChart
 * - 最初と最後の値を比べて増加・減少・横ばいを判定し（sparkTrend）、trendColors で色を変える
 * - 面（fill）は線の色を上から下へ薄くするグラデーション。最後の点を丸で強調できる
 * - 座標計算（sparkPoints / sparkPath）は純粋関数で export。null は欠損として線を途切れさせる
 * - 装飾的に小さく出すので role="img" と aria-label（最小・最大・最新・増減）で内容を伝える
 */

import { useId } from "react";

export type SparkTrend = "up" | "down" | "flat";

/** 最初と最後の有効値を比べた傾向 */
export function sparkTrend(data: (number | null)[]): SparkTrend {
  const vals = data.filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  if (vals.length < 2) return "flat";
  const d = vals[vals.length - 1] - vals[0];
  return d > 0 ? "up" : d < 0 ? "down" : "flat";
}

/** 各値の座標（null は null のまま）。上下に pad px の余白 */
export function sparkPoints(
  data: (number | null)[],
  width: number,
  height: number,
  pad = 2,
): ([number, number] | null)[] {
  const vals = data.filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min;
  const n = data.length;
  return data.map((v, i) => {
    if (v === null || !Number.isFinite(v)) return null;
    const x = n <= 1 ? width / 2 : pad + (i / (n - 1)) * (width - pad * 2);
    const y =
      span === 0
        ? height / 2
        : pad + (1 - (v - min) / span) * (height - pad * 2);
    return [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
  });
}

/** 線の d 属性（欠損で区切る）と、面の d 属性 */
export function sparkPath(
  points: ([number, number] | null)[],
  height: number,
): { line: string; area: string } {
  let line = "";
  let area = "";
  let seg: [number, number][] = [];
  const flush = () => {
    if (seg.length) {
      line += seg.map(([x, y], j) => `${j ? "L" : "M"}${x} ${y}`).join("");
      if (seg.length > 1)
        area +=
          `M${seg[0][0]} ${height}` +
          seg.map(([x, y]) => `L${x} ${y}`).join("") +
          `L${seg[seg.length - 1][0]} ${height}Z`;
    }
    seg = [];
  };
  points.forEach((p) => (p ? seg.push(p) : flush()));
  flush();
  return { line, area };
}

export interface SparklineProps {
  data: (number | null)[];
  width?: number;
  height?: number;
  /** 線の色（trendColors が無いとき） */
  color?: string;
  /** 増減で色を変える */
  trendColors?: { up: string; down: string; flat?: string };
  /** 面を塗る */
  fill?: boolean;
  /** 最後の点を丸で出す */
  showLast?: boolean;
  strokeWidth?: number;
  /** 読み上げ用の説明（例: 「売上の推移」） */
  label: string;
  formatValue?: (v: number) => string;
  className?: string;
}

const TREND_WORD: Record<SparkTrend, string> = {
  up: "増加",
  down: "減少",
  flat: "横ばい",
};

export function Sparkline({
  data,
  width = 120,
  height = 32,
  color = "#0072B2",
  trendColors,
  fill = false,
  showLast = true,
  strokeWidth = 1.75,
  label,
  formatValue = (v) => v.toLocaleString("ja-JP"),
  className = "",
}: SparklineProps) {
  const gid = `spark${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const trend = sparkTrend(data);
  const stroke = trendColors
    ? trend === "flat"
      ? (trendColors.flat ?? "#64748b")
      : trendColors[trend]
    : color;
  const pts = sparkPoints(data, width, height, strokeWidth + 2);
  const { line, area } = sparkPath(pts, height);
  const vals = data.filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  let lastIdx = -1;
  for (let i = pts.length - 1; i >= 0; i--)
    if (pts[i]) {
      lastIdx = i;
      break;
    }
  const last = lastIdx >= 0 ? pts[lastIdx] : null;
  const desc = vals.length
    ? `${label}: 最新 ${formatValue(vals[vals.length - 1])}、最小 ${formatValue(Math.min(...vals))}、最大 ${formatValue(Math.max(...vals))}、${TREND_WORD[trend]}`
    : `${label}: データなし`;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={desc}
      data-trend={trend}
      className={["inline-block align-middle", className].join(" ")}
    >
      <title>{desc}</title>
      {fill && (
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0" />
          </linearGradient>
        </defs>
      )}
      {fill && area && <path d={area} fill={`url(#${gid})`} />}
      {line && (
        <path
          d={line}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {showLast && last && (
        <circle
          cx={last[0]}
          cy={last[1]}
          r={strokeWidth + 1.25}
          fill={stroke}
          stroke="#fff"
          strokeWidth="1"
        />
      )}
    </svg>
  );
}
