/**
 * 月額料金の日割り（月極駐車場・賃貸・SaaS の月の途中の契約開始・解約）と、解約予告期間から最短の解約日を求める純粋関数。
 * 日付は 'YYYY-MM-DD'（両端を含む）。月をまたぐ期間は月ごとに分け、丸めた月が丸ごと入っていれば日割りせず月額にする。金額は円の整数で、丸めは月ごとに 1 回。
 */
import { divideRound, type Rounding } from './money';
import { addDays, addMonths, type DateStr } from './jpHolidays';

export type ProrationBasis = 'calendar' | 'thirty'; // calendar: その月の暦日数で割る / thirty: 30 日で割る（30 日以上は満額）
export type MonthSegment = { month: string; from: DateStr; to: DateStr; days: number; daysInMonth: number; full: boolean };
export type ProrationLine = MonthSegment & { amount: number };

const DAY = 86_400_000;
function utc(s: DateStr): number {
  addDays(s, 0); // 形式と実在の検査（不正なら RangeError）
  return Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
}
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const endOfMonthOf = (s: DateStr): DateStr => `${s.slice(0, 7)}-${String(daysIn(Number(s.slice(0, 4)), Number(s.slice(5, 7)))).padStart(2, '0')}`;

/** 期間（両端を含む）を月ごとに分ける。from > to は空配列。 */
export function splitByMonth(from: DateStr, to: DateStr): MonthSegment[] {
  if (utc(from) > utc(to)) return [];
  const out: MonthSegment[] = [];
  for (let cur = from; cur <= to; ) {
    const eom = endOfMonthOf(cur);
    const end = eom < to ? eom : to;
    const y = Number(cur.slice(0, 4)), m = Number(cur.slice(5, 7));
    const days = (utc(end) - utc(cur)) / DAY + 1;
    const dim = daysIn(y, m);
    out.push({ month: cur.slice(0, 7), from: cur, to: end, days, daysInMonth: dim, full: days === dim });
    cur = addDays(end, 1);
  }
  return out;
}

/**
 * 月額 monthly（円）を期間で日割りする。満月は月額、端の月だけ monthly × 日数 ÷（暦日数 または 30）を丸める（既定は切り捨て）。
 * 例: 月額 10,000 円・11/10〜11/30（21 日、11 月は 30 日）→ 7,000 円。
 */
export function prorate(monthly: number, from: DateStr, to: DateStr, o: { basis?: ProrationBasis; rounding?: Rounding } = {}): { total: number; lines: ProrationLine[] } {
  if (!Number.isSafeInteger(monthly) || monthly < 0) throw new RangeError('monthly must be a non-negative integer');
  const basis = o.basis ?? 'calendar';
  const lines = splitByMonth(from, to).map((s) => {
    const den = basis === 'calendar' ? s.daysInMonth : 30;
    const amount = s.full || s.days >= den ? monthly : divideRound(monthly * s.days, den, o.rounding ?? 'floor');
    return { ...s, amount };
  });
  return { total: lines.reduce((n, l) => n + l.amount, 0), lines };
}

/**
 * 解約の申し出日から、最短の解約日（契約の最終日）を求める。
 * noticeMonths か月（または noticeDays 日）後の前日以降で、monthEnd: true なら、その日を含む月の末日にそろえる。
 * 例: 1 か月前予告・月末解約、11/10 に申し出 → 12/9 以降の月末 → 12/31。11/1 の申し出 → 11/30（翌月 1 日の前日まで）。
 */
export function earliestEndDate(requestedOn: DateStr, o: { noticeMonths?: number; noticeDays?: number; monthEnd?: boolean }): DateStr {
  if ((o.noticeMonths === undefined) === (o.noticeDays === undefined)) throw new RangeError('specify exactly one of noticeMonths / noticeDays');
  const n = o.noticeMonths ?? o.noticeDays!;
  if (!Number.isInteger(n) || n < 0) throw new RangeError('notice must be a non-negative integer');
  const min = addDays(o.noticeMonths !== undefined ? addMonths(requestedOn, n) : addDays(requestedOn, n), -1);
  const end = min < requestedOn ? requestedOn : min;
  return o.monthEnd ? endOfMonthOf(end) : end;
}

/** 希望の解約日が予告期間・月末の条件を満たすか。満たさなければ最短の日を返す。 */
export function checkEndDate(requestedOn: DateStr, desiredEnd: DateStr, o: { noticeMonths?: number; noticeDays?: number; monthEnd?: boolean }): { ok: true } | { ok: false; reason: 'too_early' | 'not_month_end'; earliest: DateStr } {
  const earliest = earliestEndDate(requestedOn, o);
  utc(desiredEnd);
  if (desiredEnd < earliest) return { ok: false, reason: 'too_early', earliest };
  if (o.monthEnd && endOfMonthOf(desiredEnd) !== desiredEnd) return { ok: false, reason: 'not_month_end', earliest };
  return { ok: true };
}
