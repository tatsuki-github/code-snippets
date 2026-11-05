/**
 * 予約枠の計算（営業時間・刻み・所要時間・同時対応数・既存予約・受付締切）。DB に依存しない純粋関数。日本国内（JST, +09:00 固定）向け。
 * 時刻は UTC の Date／ISO 文字列で受け渡し、営業時間 "HH:MM" と日付 "YYYY-MM-DD" だけを JST として解釈する。
 */
export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
export type DateStr = string;

/** UTC の時刻 → JST の日付（YYYY-MM-DD）。 */
export const jstDateOf = (d: Date): DateStr => new Date(d.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);
/** JST の日付と "HH:MM" → UTC の Date。 */
export function fromJst(date: DateStr, hhmm: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) throw new RangeError('invalid JST date or time');
  const d = new Date(`${date}T${hhmm}:00.000+09:00`);
  if (Number.isNaN(d.getTime()) || jstDateOf(d) !== date) throw new RangeError('non-existent date'); // 2/30 のような日付を拒否
  return d;
}
/** JST の曜日（0=日 … 6=土）。 */
export const jstWeekday = (date: DateStr): number => new Date(`${date}T00:00:00.000Z`).getUTCDay();
/** UTC の時刻 → JST の "HH:MM"。 */
export const jstTimeOf = (d: Date): string => new Date(d.getTime() + JST_OFFSET_MS).toISOString().slice(11, 16);

export type Interval = { start: Date; end: Date };
export type SlotRule = {
  openTime: string;
  closeTime: string;
  /** 開始時刻の刻み（分）。 */
  slotMinutes: number;
  /** 同じ時間帯に受けられる数（施術者・ベッド数）。 */
  capacity: number;
  /** 受付締切: now からこの分数以降の枠だけ出す。 */
  minLeadMinutes?: number;
  /** 何日先まで受け付けるか（既定 60）。 */
  maxAdvanceDays?: number;
};
export type Slot = { time: string; startsAt: string; remaining: number };

/**
 * その日の空き枠を返す。booked は占有中の区間（後片付け時間を含めた終了時刻にしておく）。
 * 営業日の判定（定休日・祝日・臨時休業）は呼び出し側で行い、休業なら呼ばない。
 */
export function availableSlots(date: DateStr, rule: SlotRule, durationMin: number, bufferMin: number, booked: readonly Interval[], now: Date): Slot[] {
  if (!Number.isInteger(rule.slotMinutes) || rule.slotMinutes < 1 || !Number.isInteger(rule.capacity) || rule.capacity < 1) throw new RangeError('invalid slot rule');
  if (!Number.isInteger(durationMin) || durationMin < 1 || durationMin > 24 * 60) throw new RangeError('invalid duration');
  const open = fromJst(date, rule.openTime);
  const close = fromJst(date, rule.closeTime);
  const earliest = now.getTime() + (rule.minLeadMinutes ?? 0) * 60_000;
  const latest = now.getTime() + (rule.maxAdvanceDays ?? 60) * 86_400_000;
  const out: Slot[] = [];
  for (let t = open.getTime(); t + durationMin * 60_000 <= close.getTime(); t += rule.slotMinutes * 60_000) {
    if (t < earliest || t > latest) continue;
    const blockedUntil = t + (durationMin + bufferMin) * 60_000;
    const used = booked.filter((b) => b.start.getTime() < blockedUntil && b.end.getTime() > t).length;
    const remaining = rule.capacity - used;
    if (remaining > 0) out.push({ time: jstTimeOf(new Date(t)), startsAt: new Date(t).toISOString(), remaining });
  }
  return out;
}
