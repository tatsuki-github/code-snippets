/**
 * 温度の管理（コールドチェーン・倉庫・実験・農業）。センサーの記録から、許容範囲を外れた区間（逸脱）、平均動力学温度（MKT）、
 * 積算温度（生育・発酵の目安）を出す。時刻は ms、温度は ℃。外部ライブラリ不要。
 */
export type Reading = { t: number; temp: number };
export type Excursion = { start: number; end: number; durationMs: number; peak: number; kind: 'high' | 'low' };

/**
 * 逸脱区間を探す。記録は「次の記録まで同じ温度」とみなす（最後の記録は endAt まで）。
 * minDurationMs 未満の短い逸脱は無視（ドア開閉などの一時的な揺れ）。range は含む（境界ちょうどは許容内）。
 */
export function findExcursions(readings: Reading[], range: { min?: number; max?: number }, o: { endAt?: number; minDurationMs?: number } = {}): Excursion[] {
  if (readings.some((r, i) => !Number.isFinite(r.temp) || !Number.isFinite(r.t) || (i > 0 && r.t <= readings[i - 1]!.t))) throw new RangeError('記録は時刻の昇順で、数値にしてください');
  const out: Excursion[] = [];
  let cur: Excursion | null = null;
  const end = o.endAt ?? readings.at(-1)?.t ?? 0;
  const flush = (until: number) => {
    if (!cur) return;
    cur.end = until;
    cur.durationMs = until - cur.start;
    if (cur.durationMs >= (o.minDurationMs ?? 0) && cur.durationMs > 0) out.push(cur);
    cur = null;
  };
  readings.forEach((r, i) => {
    const kind = range.max !== undefined && r.temp > range.max ? 'high' : range.min !== undefined && r.temp < range.min ? 'low' : null;
    if (cur && cur.kind !== kind) flush(r.t);
    if (kind) {
      if (!cur) cur = { start: r.t, end: r.t, durationMs: 0, peak: r.temp, kind };
      else cur.peak = kind === 'high' ? Math.max(cur.peak, r.temp) : Math.min(cur.peak, r.temp);
    }
    if (i === readings.length - 1) flush(Math.max(end, r.t));
  });
  return out;
}

/** 平均動力学温度（MKT）。変動する温度を、劣化速度が同じになる 1 つの温度に換算する（医薬品の保管評価）。ΔH は既定 83.144 kJ/mol */
export function meanKineticTemperature(temps: number[], deltaH = 83.144): number {
  if (!temps.length) throw new RangeError('温度が 1 件以上必要です');
  const R = 0.0083144; // kJ/(mol·K)
  const sum = temps.reduce((s, c) => s + Math.exp(-deltaH / (R * (c + 273.15))), 0);
  return deltaH / R / -Math.log(sum / temps.length) - 273.15;
}

/**
 * 積算温度（有効積算温度・GDD）。1 日の (最高 + 最低) / 2 - 基準温度（負なら 0）を日ごとに足す。
 * 上限を超える最高気温は upper に丸める（作物の生育が頭打ちになるため）。到達した日（threshold 以上になった最初の日）も返す。
 */
export function growingDegreeDays(days: { date: string; tmax: number; tmin: number }[], base: number, o: { upper?: number; threshold?: number } = {}) {
  let total = 0;
  const daily: { date: string; gdd: number; cumulative: number }[] = [];
  let reached: string | null = null;
  for (const d of days) {
    if (d.tmax < d.tmin) throw new RangeError(`最高気温が最低気温より低いです: ${d.date}`);
    const hi = Math.min(d.tmax, o.upper ?? Infinity), lo = Math.min(d.tmin, o.upper ?? Infinity);
    const gdd = Math.max(0, (hi + Math.max(lo, base)) / 2 - base); // 最低気温も基準で切り上げる（修正法）
    total += gdd;
    daily.push({ date: d.date, gdd, cumulative: total });
    if (reached === null && o.threshold !== undefined && total >= o.threshold) reached = d.date;
  }
  return { total, daily, reachedOn: reached };
}
