/**
 * 設備総合効率（OEE）と停止ロスの分析（製造ライン・工作機械）。OEE = 時間稼働率 × 性能稼働率 × 良品率。
 * - mergeIntervals: 重なる・接する停止の区間を 1 つにまとめる（二重に数えない）。clipTo で稼働計画の時間内に切り取る
 * - plannedMinutes: 稼働計画（始業〜終業）から計画停止（昼休み・朝礼）を引いた負荷時間（分）
 * - calcOee: 負荷時間・停止時間（分）・理想サイクルタイム（秒/個）・総生産数・良品数から、3 つの率と OEE、ロス時間（分）の内訳を返す
 *     時間稼働率 = (負荷時間 − 停止) ÷ 負荷時間、性能稼働率 = 理想サイクル × 総生産数 ÷ 稼働時間、良品率 = 良品数 ÷ 総生産数
 *     性能稼働率が 1 を超える（理想サイクルが遅すぎる・数え間違い）ときは cap せず performanceOver で知らせる
 * - paretoLosses: 停止の理由別に合計時間の多い順と累積割合（パレート図）
 * 時刻は ISO 文字列またはミリ秒。率は 0〜1（小数）。分は小数も可。
 */
const toMs = (t: string | number): number => { const n = typeof t === 'number' ? t : Date.parse(t); if (!Number.isFinite(n)) throw new RangeError(`invalid time: ${String(t)}`); return n; };
export type Interval = { start: number; end: number };

export function mergeIntervals(list: readonly { start: string | number; end: string | number }[], clipTo?: { start: string | number; end: string | number }): Interval[] {
  const lo = clipTo ? toMs(clipTo.start) : -Infinity; const hi = clipTo ? toMs(clipTo.end) : Infinity;
  for (const x of list) if (toMs(x.end) < toMs(x.start)) throw new RangeError('end is before start');
  const xs = list.map((x) => ({ start: Math.max(toMs(x.start), lo), end: Math.min(toMs(x.end), hi) })).filter((x) => x.end > x.start);
  xs.sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const x of xs) { const last = out[out.length - 1]; if (last && x.start <= last.end) last.end = Math.max(last.end, x.end); else out.push({ ...x }); }
  return out;
}
export const minutesOf = (iv: readonly Interval[]): number => iv.reduce((s, x) => s + (x.end - x.start) / 60_000, 0);

/** 稼働計画の時間（分）から計画停止を引く（計画停止は稼働計画の外にはみ出した分を数えない）。 */
export function plannedMinutes(shift: { start: string | number; end: string | number }, plannedBreaks: readonly { start: string | number; end: string | number }[] = []): number {
  const s = toMs(shift.start), e = toMs(shift.end);
  if (e <= s) throw new RangeError('shift end must be after start');
  return (e - s) / 60_000 - minutesOf(mergeIntervals(plannedBreaks, shift));
}

export type OeeInput = { plannedMin: number; downtimeMin: number; idealCycleSec: number; totalCount: number; goodCount: number };
export type OeeResult = {
  availability: number; performance: number; quality: number; oee: number; runMin: number;
  /** ロス時間（分）: 停止ロス・性能ロス（理想より遅い分）・不良ロス（不良品に使った分）。 */ loss: { availabilityMin: number; performanceMin: number; qualityMin: number };
  performanceOver: boolean;
};
const r4 = (x: number) => Math.round(x * 10000) / 10000;
export function calcOee(i: OeeInput): OeeResult {
  for (const [k, v] of Object.entries(i)) if (!Number.isFinite(v) || v < 0) throw new RangeError(`${k} must be a non-negative number`);
  if (i.plannedMin <= 0) throw new RangeError('plannedMin must be positive');
  if (i.downtimeMin > i.plannedMin) throw new RangeError('downtime exceeds planned time');
  if (i.goodCount > i.totalCount) throw new RangeError('goodCount exceeds totalCount');
  if (i.idealCycleSec <= 0) throw new RangeError('idealCycleSec must be positive');
  const runMin = i.plannedMin - i.downtimeMin;
  const availability = runMin / i.plannedMin;
  const idealMin = (i.idealCycleSec * i.totalCount) / 60; // 理想のペースで作れたはずの時間
  const performance = runMin === 0 ? 0 : idealMin / runMin;
  const quality = i.totalCount === 0 ? 0 : i.goodCount / i.totalCount;
  const goodMin = (i.idealCycleSec * i.goodCount) / 60;
  return {
    availability: r4(availability), performance: r4(performance), quality: r4(quality), oee: r4(availability * performance * quality), runMin,
    loss: { availabilityMin: i.downtimeMin, performanceMin: Math.round((runMin - idealMin) * 100) / 100, qualityMin: Math.round((idealMin - goodMin) * 100) / 100 },
    performanceOver: performance > 1,
  };
}

/** 停止の理由別の合計（分）を多い順に、累積割合つきで。 */
export function paretoLosses(events: readonly { reason: string; minutes: number }[]): { reason: string; minutes: number; share: number; cumulative: number }[] {
  const m = new Map<string, number>();
  for (const e of events) { if (!Number.isFinite(e.minutes) || e.minutes < 0) throw new RangeError('minutes must be non-negative'); m.set(e.reason, (m.get(e.reason) ?? 0) + e.minutes); }
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  let acc = 0;
  return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([reason, minutes]) => { acc += minutes; return { reason, minutes: Math.round(minutes * 100) / 100, share: total ? r4(minutes / total) : 0, cumulative: total ? r4(acc / total) : 0 }; });
}
