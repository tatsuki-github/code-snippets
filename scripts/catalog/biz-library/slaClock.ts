import { isBusinessDay, type BusinessDayOptions } from './jpHolidays';

/**
 * 営業時間内だけ進む SLA の時計（問い合わせ対応の「初回応答 4 営業時間以内」「解決 3 営業日以内」など）。日本時間（時差 +9、夏時間なし）の営業日・営業時間で、
 * 期限の計算・経過時間の計算・「お客様の返信待ち」などで時計を止める区間の除外を行う。祝日は jpHolidays の営業日判定を使う。純粋関数で、現在時刻は呼び出し側から渡す。
 */
export type SlaCalendar = { /** 始業 "HH:MM"。 */ open: string; /** 終業 "HH:MM"（始業より後）。 */ close: string; /** 昼休みなど営業時間から除く時間帯（任意、1 つ）。 */ lunch?: { from: string; to: string }; days?: BusinessDayOptions };
export type Pause = { from: Date; /** 再開した時刻。無ければ今も停止中。 */ to?: Date };

const JST = 9 * 3600_000, DAY = 86_400_000;
const mins = (hhmm: string) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm); if (!m) throw new RangeError(`invalid time: ${hhmm}`); return Number(m[1]) * 60 + Number(m[2]); };
const dateOf = (ms: number) => new Date(ms + JST).toISOString().slice(0, 10);
const dayStart = (date: string) => Date.parse(`${date}T00:00:00Z`) - JST; // その JST 日の 0:00 の UTC ミリ秒

/** その日の営業時間帯（UTC ミリ秒の区間の配列）。休業日は空。 */
function windows(date: string, c: SlaCalendar): [number, number][] {
  const o = mins(c.open), e = mins(c.close);
  if (e <= o) throw new RangeError('close must be after open');
  if (!isBusinessDay(date, c.days)) return [];
  const base = dayStart(date);
  if (!c.lunch) return [[base + o * 60_000, base + e * 60_000]];
  const lf = mins(c.lunch.from), lt = mins(c.lunch.to);
  if (lf < o || lt > e || lt <= lf) throw new RangeError('lunch must be inside business hours');
  return [[base + o * 60_000, base + lf * 60_000], [base + lt * 60_000, base + e * 60_000]];
}

/** start から営業時間で minutes 分たった時刻（期限）。start が営業時間外なら、次の始業から数える。 */
export function addBusinessMinutes(start: Date, minutes: number, c: SlaCalendar): Date {
  if (!Number.isFinite(minutes) || minutes < 0) throw new RangeError('minutes must be >= 0');
  let left = Math.round(minutes) * 60_000, t = start.getTime();
  let date = dateOf(t);
  for (let i = 0; i < 4000; i++) {
    for (const [a, b] of windows(date, c)) {
      if (b <= t) continue;
      const from = Math.max(a, t);
      if (b - from >= left) return new Date(from + left);
      left -= b - from;
    }
    date = dateOf(dayStart(date) + DAY + 1);
    t = 0;
  }
  throw new RangeError('営業日が見つかりません（営業日の設定を確認してください）');
}

/** from から to までに含まれる営業時間（分、端数は切り捨て）。pauses の区間は除く（重なりがあっても二重に引かない）。 */
export function businessMinutesBetween(from: Date, to: Date, c: SlaCalendar, pauses: readonly Pause[] = []): number {
  if (to.getTime() <= from.getTime()) return 0;
  const stops = pauses.map((p) => [p.from.getTime(), (p.to ?? to).getTime()] as [number, number]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const s of stops) { const last = merged[merged.length - 1]; if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else merged.push([...s]); }
  let total = 0;
  const first = dateOf(from.getTime()), last = dateOf(to.getTime());
  for (let d = first; d <= last; d = dateOf(dayStart(d) + DAY + 1)) {
    for (const [a, b] of windows(d, c)) {
      let lo = Math.max(a, from.getTime()), hi = Math.min(b, to.getTime());
      if (hi <= lo) continue;
      let span = hi - lo;
      for (const [pa, pb] of merged) span -= Math.max(0, Math.min(hi, pb) - Math.max(lo, pa));
      total += span;
    }
  }
  return Math.floor(total / 60_000);
}

/**
 * 停止区間（お客様の返信待ちなど）を考慮した期限。start から営業時間で minutes 分「動いた」時刻を、停止の分だけ後ろへずらして求める。
 * 停止中（to なし）のときは null（時計が止まっていて期限が決まらない）。
 */
export function dueWithPauses(start: Date, minutes: number, c: SlaCalendar, pauses: readonly Pause[] = []): Date | null {
  if (pauses.some((p) => !p.to)) return null;
  const sorted = [...pauses].sort((a, b) => a.from.getTime() - b.from.getTime());
  let due = addBusinessMinutes(start, minutes, c);
  for (let i = 0; i < 1000; i++) {
    const worked = businessMinutesBetween(start, due, c, sorted);
    if (worked >= Math.round(minutes)) return due;
    due = addBusinessMinutes(due, Math.round(minutes) - worked, c);
  }
  throw new RangeError('期限を求められませんでした');
}
