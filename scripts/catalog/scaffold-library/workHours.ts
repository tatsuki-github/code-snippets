import { fromJst, jstDateOf, jstWeekday, type DateStr } from './bookingSlots';

/**
 * 労働時間の集計（日本の労働基準法の考え方）: 打刻列 → 勤務（出勤〜退勤）→ 日ごとの労働時間・休憩・深夜・法定外残業・法定休日労働 → 期間集計（週40時間・月60時間超）。
 * 日付は JST。入力はすべて UTC の Date。純粋関数で DB に依存しない。
 */
export type PunchKind = 'in' | 'out' | 'break_start' | 'break_end';
export type Punch = { kind: PunchKind; at: Date };
export type HoursRule = {
  /** 丸め単位（分）。1=丸めなし（原則）。2以上は出勤を切り上げ・退勤を切り捨てる。端数の切り捨ては労働者に不利なため、労使で定めた場合に限ること。 */
  roundUnitMin?: number;
  /** 休憩の打刻がない日に差し引く休憩（分）と、その適用条件（拘束がこの分数を超える日）。 */
  breakMinutes?: number;
  breakAfterMin?: number;
  /** 法定休日の曜日（0=日 … 6=土、-1=なし）。この日の労働は時間外とは別に集計する。 */
  legalHolidayWeekday?: number;
};
export type Issue = 'missing_out' | 'orphan_out' | 'orphan_break' | 'break_unclosed' | 'too_long' | 'break_short' | 'crosses_legal_holiday';
export type Shift = { workDate: DateStr; start: Date; end: Date | null; breaks: { start: Date; end: Date }[]; issues: Issue[] };

const MIN = 60_000;
export const DAILY_LEGAL_MIN = 8 * 60;
export const WEEKLY_LEGAL_MIN = 40 * 60;
export const MONTHLY_OVER_60H_MIN = 60 * 60;

export function roundTo(d: Date, unitMin: number, dir: 'up' | 'down'): Date {
  if (unitMin <= 1) return d;
  const u = unitMin * MIN;
  const t = d.getTime();
  return new Date(dir === 'up' ? Math.ceil(t / u) * u : Math.floor(t / u) * u); // JST は UTC+9 で 15 分の倍数だけずれるので、UTC 基準でも分の区切りは一致する
}

/** 打刻列を勤務に組み立てる。打刻漏れ・順序の乱れは issues に記録し、集計では end が null の勤務を除外する。 */
export function buildShifts(punches: readonly Punch[]): Shift[] {
  const sorted = [...punches].sort((a, b) => a.at.getTime() - b.at.getTime() || order(a.kind) - order(b.kind));
  const shifts: Shift[] = [];
  let cur: Shift | null = null;
  let openBreak: Date | null = null;
  const close = (s: Shift, end: Date | null) => {
    if (openBreak) { s.issues.push('break_unclosed'); openBreak = null; }
    s.end = end;
    if (!end) s.issues.push('missing_out');
    else if (end.getTime() - s.start.getTime() > 24 * 60 * MIN) s.issues.push('too_long');
    shifts.push(s);
  };
  const orphans: Shift[] = [];
  for (const p of sorted) {
    if (p.kind === 'in') {
      if (cur) close(cur, null);
      cur = { workDate: jstDateOf(p.at), start: p.at, end: null, breaks: [], issues: [] };
    } else if (p.kind === 'out') {
      if (!cur) orphans.push({ workDate: jstDateOf(p.at), start: p.at, end: null, breaks: [], issues: ['orphan_out'] });
      else { close(cur, p.at); cur = null; }
    } else if (p.kind === 'break_start') {
      if (!cur || openBreak) (cur ?? orphans[orphans.push({ workDate: jstDateOf(p.at), start: p.at, end: null, breaks: [], issues: [] }) - 1]!).issues.push('orphan_break');
      else openBreak = p.at;
    } else if (!cur || !openBreak) (cur ?? orphans[orphans.push({ workDate: jstDateOf(p.at), start: p.at, end: null, breaks: [], issues: [] }) - 1]!).issues.push('orphan_break');
    else { cur.breaks.push({ start: openBreak, end: p.at }); openBreak = null; }
  }
  if (cur) close(cur, null);
  return [...shifts, ...orphans].sort((a, b) => a.start.getTime() - b.start.getTime());
}
const order = (k: PunchKind) => ({ in: 0, break_start: 1, break_end: 2, out: 3 })[k];

/** 次に打刻できる種別（画面のボタン制御と、サーバーでの不正な打刻の拒否に使う）。 */
export function allowedNext(punches: readonly Punch[]): PunchKind[] {
  const sorted = [...punches].sort((a, b) => a.at.getTime() - b.at.getTime() || order(a.kind) - order(b.kind));
  let state: 'out' | 'working' | 'break' = 'out';
  for (const p of sorted) state = p.kind === 'in' ? 'working' : p.kind === 'out' ? 'out' : p.kind === 'break_start' ? 'break' : 'working';
  return state === 'out' ? ['in'] : state === 'working' ? ['break_start', 'out'] : ['break_end'];
}

const overlap = (aS: number, aE: number, bS: number, bE: number) => Math.max(0, Math.min(aE, bE) - Math.max(aS, bS));

/** 深夜（22:00〜翌5:00 JST）に含まれる区間の分数。 */
export function nightMinutesIn(start: Date, end: Date): number {
  let total = 0;
  const first = new Date(start.getTime() - 24 * 60 * MIN);
  for (let d = jstDateOf(first); ; d = nextDate(d)) {
    const day0 = fromJst(d, '00:00').getTime();
    if (day0 > end.getTime()) break;
    total += overlap(start.getTime(), end.getTime(), day0, day0 + 5 * 60 * MIN) + overlap(start.getTime(), end.getTime(), day0 + 22 * 60 * MIN, day0 + 24 * 60 * MIN);
  }
  return total / MIN;
}
const nextDate = (d: DateStr) => jstDateOf(new Date(fromJst(d, '00:00').getTime() + 36 * 60 * MIN));
const addDate = (d: DateStr, n: number) => jstDateOf(new Date(fromJst(d, '12:00').getTime() + n * 24 * 60 * MIN));

export type DayResult = {
  workDate: DateStr; start: Date; end: Date | null; issues: Issue[];
  workMinutes: number; breakMinutes: number; nightMinutes: number;
  /** 法定外残業（1日8時間超、週40時間超）。法定休日の労働は含めない。 */
  overtimeMinutes: number;
  /** 法定休日の労働時間。 */
  legalHolidayMinutes: number;
};

/** 勤務 1 件の労働時間。週40時間の判定は summarizeDays で行う。 */
export function calcShift(shift: Shift, rule: HoursRule = {}): DayResult {
  const base = { workDate: shift.workDate, start: shift.start, end: shift.end, issues: [...shift.issues], workMinutes: 0, breakMinutes: 0, nightMinutes: 0, overtimeMinutes: 0, legalHolidayMinutes: 0 };
  if (!shift.end) return base;
  const unit = rule.roundUnitMin ?? 1;
  const start = roundTo(shift.start, unit, 'up');
  const end = roundTo(shift.end, unit, 'down');
  if (end <= start) return base;
  const gross = (end.getTime() - start.getTime()) / MIN;
  const explicit = shift.breaks.reduce((a, b) => a + overlap(start.getTime(), end.getTime(), b.start.getTime(), b.end.getTime()) / MIN, 0);
  const auto = shift.breaks.length === 0 && gross > (rule.breakAfterMin ?? 360) ? Math.min(rule.breakMinutes ?? 60, gross) : 0;
  const brk = explicit + auto;
  const work = Math.max(0, gross - brk);
  const night = Math.max(0, nightMinutesIn(start, end) - shift.breaks.reduce((a, b) => a + nightMinutesIn(new Date(Math.max(b.start.getTime(), start.getTime())), new Date(Math.min(b.end.getTime(), end.getTime()))) , 0));
  // 休憩の法定下限（6時間超で45分、8時間超で60分）。打刻・自動控除いずれでも足りなければ警告
  if ((work > 480 && brk < 60) || (work > 360 && brk < 45)) base.issues.push('break_short');
  const holiday = (rule.legalHolidayWeekday ?? 0) >= 0 && jstWeekday(shift.workDate) === (rule.legalHolidayWeekday ?? 0);
  if (holiday && jstDateOf(end) !== shift.workDate && end.getTime() - fromJst(nextDate(shift.workDate), '00:00').getTime() > 0) base.issues.push('crosses_legal_holiday');
  return { ...base, workMinutes: work, breakMinutes: brk, nightMinutes: night, legalHolidayMinutes: holiday ? work : 0, overtimeMinutes: holiday ? 0 : Math.max(0, work - DAILY_LEGAL_MIN) };
}

/**
 * 日ごとの結果に週40時間の判定を加え、期間 [from, to]（JST の日付）の行だけを返す。
 * 週の途中から期間が始まる場合の週40時間判定のため、days には期間の前の週の初め（月曜）からのデータを含めること。
 */
export function applyWeeklyLimit(days: readonly DayResult[], opts: { legalHolidayWeekday?: number } = {}): DayResult[] {
  const sorted = [...days].sort((a, b) => a.start.getTime() - b.start.getTime());
  const out: DayResult[] = [];
  let weekKey = '';
  let regular = 0;
  let dayKey = '';
  let dayWork = 0; // 同じ日の勤務が複数あっても（中抜け）、1日8時間は日の合計で判定する
  for (const d of sorted) {
    if (d.workDate !== dayKey) { dayKey = d.workDate; dayWork = 0; }
    const wd = jstWeekday(d.workDate);
    const key = addDate(d.workDate, -((wd + 6) % 7)); // その週の月曜
    if (key !== weekKey) { weekKey = key; regular = 0; }
    if (d.legalHolidayMinutes > 0) { out.push(d); continue; } // 法定休日の労働は週40時間の計算に入れない
    const dayRegular = Math.min(d.workMinutes, Math.max(0, DAILY_LEGAL_MIN - dayWork));
    const dailyOver = d.workMinutes - dayRegular;
    dayWork += d.workMinutes;
    const weeklyOver = Math.max(0, dayRegular - Math.max(0, WEEKLY_LEGAL_MIN - regular));
    regular += dayRegular - weeklyOver;
    out.push({ ...d, overtimeMinutes: dailyOver + weeklyOver });
  }
  void opts;
  return out;
}

export type PeriodSummary = { workDays: number; workMinutes: number; breakMinutes: number; nightMinutes: number; overtimeMinutes: number; overtimeOver60Minutes: number; legalHolidayMinutes: number; issueDays: number };
export function summarizePeriod(days: readonly DayResult[], from: DateStr, to: DateStr): PeriodSummary {
  const inRange = days.filter((d) => d.workDate >= from && d.workDate <= to);
  const sum = (f: (d: DayResult) => number) => inRange.reduce((a, d) => a + f(d), 0);
  const overtime = sum((d) => d.overtimeMinutes);
  return {
    workDays: new Set(inRange.filter((d) => d.workMinutes > 0).map((d) => d.workDate)).size,
    workMinutes: sum((d) => d.workMinutes), breakMinutes: sum((d) => d.breakMinutes), nightMinutes: sum((d) => d.nightMinutes),
    overtimeMinutes: overtime, overtimeOver60Minutes: Math.max(0, overtime - MONTHLY_OVER_60H_MIN), legalHolidayMinutes: sum((d) => d.legalHolidayMinutes),
    issueDays: inRange.filter((d) => d.issues.length > 0).length,
  };
}

/** 締め日から集計期間を求める。closingDay=0 は月末締め。例: 20日締めの 2030-03 は 2030-02-21〜2030-03-20。 */
export function closingPeriod(month: string, closingDay: number): { from: DateStr; to: DateStr } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m || +m[2]! < 1 || +m[2]! > 12) throw new RangeError('month must be YYYY-MM');
  const y = +m[1]!, mo = +m[2]!;
  const pad = (n: number) => String(n).padStart(2, '0');
  // その月の締め日（月末より大きい締め日は月末に丸める。30日締めの2月は28日）。前月の締め日の翌日から始めるので、月をまたいで日が抜けない
  const closeDay = (yy: number, mm: number) => { const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return closingDay <= 0 ? last : Math.min(closingDay, last); };
  const py = mo === 1 ? y - 1 : y, pm = mo === 1 ? 12 : mo - 1;
  return { from: addDate(`${py}-${pad(pm)}-${pad(closeDay(py, pm))}`, 1), to: `${month}-${pad(closeDay(y, mo))}` };
}
export const weekStartOf = (d: DateStr): DateStr => addDate(d, -((jstWeekday(d) + 6) % 7));
export const addDays = addDate;
/** 分 → "H:MM"（給与ソフトの取り込みや目視確認向け）。 */
export const hhmm = (min: number) => {
  const t = Math.round(min); // 先に分へ丸める（119.6 分が "1:60" にならないように）
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
