/** Format USD (or USD-equivalent) for daily cost chart axis/tooltips. */
export function formatDailyChartValue(
  usd: number,
  usdJpyRate: number | null | undefined,
): string {
  if (!Number.isFinite(usd)) return '—';
  if (usdJpyRate != null && Number.isFinite(usdJpyRate) && usdJpyRate > 0) {
    return formatChartYen(usd * usdJpyRate);
  }
  return `$${Number(usd).toFixed(2)}`;
}

/** Sub-yen ticks stay distinct (ceil to ¥1 made every tick look the same). */
export function formatChartYen(jpy: number): string {
  if (!Number.isFinite(jpy) || jpy === 0) return '¥0';
  const sign = jpy < 0 ? '-' : '';
  const n = Math.abs(jpy);
  if (n < 1) {
    return `${sign}¥${n.toLocaleString('ja-JP', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    })}`;
  }
  if (n < 10) {
    return `${sign}¥${n.toLocaleString('ja-JP', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    })}`;
  }
  return `${sign}¥${Math.round(n).toLocaleString('ja-JP')}`;
}
