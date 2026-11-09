/**
 * 勤務割（シフト・乗務・当直）の制約チェック。勤務の重なり・勤務間インターバル・1 勤務の長さ・連続勤務日数・
 * 期間ごとの勤務時間の上限（直近 n 日）・深夜勤務の回数・休日の確保 を、割り当ての案に対して調べる。航空の乗員・看護・運行管理・工場の交代制向け。
 * - 日付は日本時間（UTC+9）の暦の日。日をまたぐ勤務は、触れた両方の日を勤務日に数える。時刻は ISO 8601（タイムゾーン付き）
 * - checkRoster: 既存の割り当て全体の違反を並べる。canAssign: 新しい割り当てを足したときに「新しく出る違反」だけを返す（既存の違反は責めない）
 * - 上限の数値（11 時間・6 日・28 日 100 時間など）は法令・協約・社内基準で決まる。この部品は数値を持たず、渡された規則を機械的に調べる
 * 結果は入力の順に左右されない。純粋関数。
 */
export type Duty = {
  id: string;
  start: string;
  end: string;
  /** 数える勤務時間（分）。乗務時間のように拘束時間と違うときに渡す。省略なら end − start */
  minutes?: number;
};
export type Rules = {
  /** 勤務と勤務のあいだの最低の休息（分） */
  minRestMin?: number;
  /** 1 勤務の拘束時間の上限（分） */
  maxDutyMin?: number;
  /** 連続して勤務してよい日数の上限 */
  maxConsecutiveDays?: number;
  /** 直近 days 日（当日を含む）の勤務時間の合計の上限（分）。複数指定可 */
  windows?: readonly { days: number; maxMin: number }[];
  /** 深夜（22:00〜翌 5:00）にかかる勤務の、直近 days 日の回数の上限 */
  nightLimit?: { days: number; maxCount: number };
  /** 任意の連続 days 日のうち、勤務のない日が最低 off 日 */
  daysOff?: { days: number; off: number };
};
export type Rule = 'overlap' | 'rest' | 'duty_length' | 'consecutive_days' | 'window_minutes' | 'night_count' | 'days_off';
export type Violation = { rule: Rule; dutyId: string; message: string; detail: Record<string, number | string> };

const MIN = 60_000;
const DAY = 86_400_000;
const JST = 9 * 3_600_000;
const tms = (s: string): number => {
  const ms = /(?:Z|[+-]\d{2}:?\d{2})$/.test(s) ? Date.parse(s) : NaN;
  if (Number.isNaN(ms)) throw new RangeError(`invalid time (ISO 8601 with time zone): ${s}`);
  return ms;
};
/** 日本時間の暦の日の通し番号 */
const dayOf = (ms: number) => Math.floor((ms + JST) / DAY);
const dateStr = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

type D = { id: string; s: number; e: number; minutes: number };
function prepare(duties: readonly Duty[]): D[] {
  const ids = new Set<string>();
  const out = duties.map((d) => {
    if (ids.has(d.id)) throw new RangeError(`duplicate duty id: ${d.id}`);
    ids.add(d.id);
    const s = tms(d.start); const e = tms(d.end);
    if (e <= s) throw new RangeError(`duty must end after it starts: ${d.id}`);
    const minutes = d.minutes ?? Math.round((e - s) / MIN);
    if (!Number.isFinite(minutes) || minutes < 0) throw new RangeError(`minutes must be non-negative: ${d.id}`);
    return { id: d.id, s, e, minutes };
  });
  return out.sort((a, b) => a.s - b.s || a.e - b.e || (a.id < b.id ? -1 : 1));
}
function checkRules(r: Rules): void {
  const pos = (n: number | undefined, name: string) => { if (n !== undefined && (!Number.isInteger(n) || n < 0)) throw new RangeError(`${name} must be a non-negative integer`); };
  pos(r.minRestMin, 'minRestMin'); pos(r.maxDutyMin, 'maxDutyMin'); pos(r.maxConsecutiveDays, 'maxConsecutiveDays');
  for (const w of r.windows ?? []) { pos(w.maxMin, 'window.maxMin'); if (!Number.isInteger(w.days) || w.days < 1) throw new RangeError('window.days must be a positive integer'); }
  if (r.nightLimit && (!Number.isInteger(r.nightLimit.days) || r.nightLimit.days < 1)) throw new RangeError('nightLimit.days must be a positive integer');
  if (r.daysOff && (!Number.isInteger(r.daysOff.days) || r.daysOff.days < 1 || !Number.isInteger(r.daysOff.off) || r.daysOff.off < 0 || r.daysOff.off > r.daysOff.days)) throw new RangeError('invalid daysOff');
}
/** 22:00〜翌 5:00（日本時間）に 1 分でもかかるか */
function touchesNight(s: number, e: number): boolean {
  for (let d = dayOf(s) - 1; d <= dayOf(e); d++) {
    const from = d * DAY - JST + 22 * 3_600_000; // d 日の 22:00
    const to = from + 7 * 3_600_000; // 翌 5:00
    if (s < to && e > from) return true;
  }
  return false;
}
const hm = (min: number) => `${Math.floor(min / 60)}時間${min % 60 ? `${min % 60}分` : ''}`;

export function checkRoster(duties: readonly Duty[], rules: Rules): Violation[] {
  checkRules(rules);
  const ds = prepare(duties);
  const v: Violation[] = [];
  const seen = new Set<string>();
  const add = (x: Violation) => { const k = `${x.rule}:${x.dutyId}`; if (!seen.has(k)) { seen.add(k); v.push(x); } };

  for (let i = 0; i < ds.length; i++) {
    const d = ds[i]!;
    if (rules.maxDutyMin !== undefined && Math.round((d.e - d.s) / MIN) > rules.maxDutyMin) add({ rule: 'duty_length', dutyId: d.id, message: `1 勤務が上限 ${hm(rules.maxDutyMin)} を超えています`, detail: { minutes: Math.round((d.e - d.s) / MIN), max: rules.maxDutyMin } });
    const prev = ds[i - 1];
    if (prev) {
      // 直前の勤務ではなく、それまでで最も遅く終わる勤務との間で見る（長い勤務に短い勤務が包まれる場合）
      const latestEnd = Math.max(...ds.slice(0, i).map((x) => x.e));
      const lastId = ds.slice(0, i).find((x) => x.e === latestEnd)!.id;
      const gap = Math.floor((d.s - latestEnd) / MIN);
      if (gap < 0) add({ rule: 'overlap', dutyId: d.id, message: `勤務 ${lastId} と重なっています`, detail: { with: lastId, overlapMin: -gap } });
      else if (rules.minRestMin !== undefined && gap < rules.minRestMin) add({ rule: 'rest', dutyId: d.id, message: `前の勤務との間が ${hm(gap)} で、最低 ${hm(rules.minRestMin)} が必要です`, detail: { restMin: gap, required: rules.minRestMin, after: lastId } });
    }
  }
  // 勤務のある日（日をまたぐ勤務は両方の日）
  const workDays = new Map<number, string[]>();
  for (const d of ds) for (let n = dayOf(d.s); n <= dayOf(d.e - 1); n++) (workDays.get(n) ?? workDays.set(n, []).get(n)!).push(d.id);
  const days = [...workDays.keys()].sort((a, b) => a - b);

  if (rules.maxConsecutiveDays !== undefined) {
    let run = 0; let prevDay = Number.NaN;
    for (const n of days) {
      run = n === prevDay + 1 ? run + 1 : 1; prevDay = n;
      if (run > rules.maxConsecutiveDays) add({ rule: 'consecutive_days', dutyId: workDays.get(n)![0]!, message: `${dateStr(n)} で ${run} 日連続の勤務になり、上限 ${rules.maxConsecutiveDays} 日を超えます`, detail: { date: dateStr(n), days: run, max: rules.maxConsecutiveDays } });
    }
  }
  for (const w of rules.windows ?? []) {
    for (const d of ds) {
      const day = dayOf(d.s);
      const sum = ds.filter((x) => dayOf(x.s) <= day && dayOf(x.s) > day - w.days && x.s <= d.s).reduce((s, x) => s + x.minutes, 0);
      if (sum > w.maxMin) add({ rule: 'window_minutes', dutyId: d.id, message: `直近 ${w.days} 日の勤務が ${hm(sum)} で、上限 ${hm(w.maxMin)} を超えます`, detail: { days: w.days, minutes: sum, max: w.maxMin } });
    }
  }
  if (rules.nightLimit) {
    const nl = rules.nightLimit;
    const nights = ds.filter((d) => touchesNight(d.s, d.e));
    for (const d of nights) {
      const day = dayOf(d.s);
      const count = nights.filter((x) => dayOf(x.s) <= day && dayOf(x.s) > day - nl.days && x.s <= d.s).length;
      if (count > nl.maxCount) add({ rule: 'night_count', dutyId: d.id, message: `直近 ${nl.days} 日の深夜勤務が ${count} 回で、上限 ${nl.maxCount} 回を超えます`, detail: { days: nl.days, count, max: nl.maxCount } });
    }
  }
  if (rules.daysOff && days.length) {
    const { days: span, off } = rules.daysOff;
    for (let s = days[0]!; s <= days[days.length - 1]! - span + 1; s++) {
      let worked = 0; let last = '';
      for (let n = s; n < s + span; n++) if (workDays.has(n)) { worked++; last = workDays.get(n)![0]!; }
      if (span - worked < off && last) add({ rule: 'days_off', dutyId: last, message: `${dateStr(s)}〜${dateStr(s + span - 1)} の ${span} 日間に休みが ${span - worked} 日しかなく、最低 ${off} 日が必要です`, detail: { from: dateStr(s), days: span, off: span - worked, required: off } });
    }
  }
  return v.sort((a, b) => ds.findIndex((x) => x.id === a.dutyId) - ds.findIndex((x) => x.id === b.dutyId) || (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0));
}

/** 割り当てを足したときに新しく出る違反（足す前から出ていた違反は含めない）。 */
export function canAssign(existing: readonly Duty[], candidate: Duty, rules: Rules): { ok: boolean; violations: Violation[] } {
  const before = new Set(checkRoster(existing, rules).map((x) => `${x.rule}:${x.dutyId}`));
  const after = checkRoster([...existing, candidate], rules);
  const violations = after.filter((x) => !before.has(`${x.rule}:${x.dutyId}`));
  return { ok: violations.length === 0, violations };
}
