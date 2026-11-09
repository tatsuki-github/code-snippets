/**
 * 繰り返しの予定（会議室の定例予約・シフト・定期の作業）を日付の一覧に展開する。毎日・毎週（曜日指定・隔週）・毎月（日付指定 / 第 n 曜日 / 最終曜日）、
 * 終了（until または count）、除外日（exdates）、休業日の扱い（そのまま・飛ばす・翌営業日・前営業日）。
 * - expand: 期間 [from, to] に入る日付を昇順で返す。count は規則が生む回数（除外日・休業日の扱いの前）で数える（iCalendar の COUNT と同じ）
 * - 週は月曜はじまりで、隔週は開始日の週を 1 週目として数える
 * - 毎月の日付指定で 29〜31 日が無い月は、月末に寄せる（monthEnd: 'clamp'、既定）か、その月は無し（'skip'）
 * 日付は 'YYYY-MM-DD'（日本時間の暦の日付）。時刻・時間帯の重なり判定は含めない。
 */
const DAY = 86_400_000;
const MAX_SPAN_DAYS = 3660;
const MAX_COUNT = 1000;
const num = (s: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
};
const str = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const dow = (n: number) => (((n + 4) % 7) + 7) % 7; // 1970-01-01 は木曜(4)。0=日曜
const ymd = (n: number) => { const d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const mondayOf = (n: number) => n - ((dow(n) + 6) % 7);

export type Rule = {
  freq: 'daily' | 'weekly' | 'monthly';
  /** 何日・何週・何か月ごとか（既定 1）。 */ interval?: number;
  start: string;
  /** weekly: 対象の曜日（0=日〜6=土。省略は開始日の曜日）。monthly で nth と組み合わせる。 */ byWeekday?: readonly number[];
  /** monthly: 日付指定（1〜31）。 */ byMonthDay?: number;
  /** monthly: 第 n 曜日（1〜4、最終は -1）。byWeekday の先頭の曜日。 */ nth?: number;
  until?: string; count?: number;
  exdates?: readonly string[];
  monthEnd?: 'clamp' | 'skip';
};
export type ExpandOptions = { from: string; to: string; /** 休業日の判定。 */ isOff?: (date: string) => boolean; /** 休業日に当たったとき: keep=そのまま / skip=その回は無し / next・previous=前後の営業日へ（既定 keep）。 */ onOff?: 'keep' | 'skip' | 'next' | 'previous' };

function validate(r: Rule) {
  num(r.start);
  if (r.until !== undefined) num(r.until);
  for (const x of r.exdates ?? []) num(x);
  const interval = r.interval ?? 1;
  if (!Number.isInteger(interval) || interval < 1 || interval > 99) throw new RangeError('interval must be 1..99');
  if (r.until !== undefined && r.count !== undefined) throw new RangeError('until と count は同時に指定できません');
  if (r.count !== undefined && (!Number.isInteger(r.count) || r.count < 1 || r.count > MAX_COUNT)) throw new RangeError(`count must be 1..${MAX_COUNT}`);
  for (const w of r.byWeekday ?? []) if (!Number.isInteger(w) || w < 0 || w > 6) throw new RangeError('byWeekday must be 0..6');
  if (r.freq === 'monthly') {
    if ((r.byMonthDay === undefined) === (r.nth === undefined)) throw new RangeError('monthly は byMonthDay か nth（第 n 曜日）のどちらか一方を指定します');
    if (r.byMonthDay !== undefined && (!Number.isInteger(r.byMonthDay) || r.byMonthDay < 1 || r.byMonthDay > 31)) throw new RangeError('byMonthDay must be 1..31');
    if (r.nth !== undefined && (![1, 2, 3, 4, -1].includes(r.nth) || (r.byWeekday ?? []).length !== 1)) throw new RangeError('nth は 1〜4 か -1 で、byWeekday に曜日を 1 つ指定します');
  } else if (r.byMonthDay !== undefined || r.nth !== undefined) throw new RangeError('byMonthDay / nth は monthly のみです');
  if (r.freq === 'daily' && (r.byWeekday ?? []).length) throw new RangeError('daily に byWeekday は指定できません');
}

/** 規則が生む日付（除外・休業の処理前）を、to まで昇順に列挙する。 */
function* base(r: Rule, to: number): Generator<number> {
  const interval = r.interval ?? 1; const start = num(r.start);
  const last = Math.min(to, r.until !== undefined ? num(r.until) : Infinity);
  const wds = r.freq === 'weekly' ? new Set(r.byWeekday?.length ? r.byWeekday : [dow(start)]) : new Set(r.byWeekday ?? []);
  const s0 = ymd(start); const startMonth = s0.y * 12 + s0.m - 1; const startWeek = mondayOf(start);
  let produced = 0;
  for (let d = start; d <= last; d++) {
    let hit = false;
    if (r.freq === 'daily') hit = (d - start) % interval === 0;
    else if (r.freq === 'weekly') hit = Math.floor((mondayOf(d) - startWeek) / 7) % interval === 0 && wds.has(dow(d));
    else {
      const { y, m, d: day } = ymd(d);
      if ((y * 12 + m - 1 - startMonth) % interval === 0) {
        if (r.byMonthDay !== undefined) {
          const ld = lastDay(y, m);
          hit = r.byMonthDay > ld ? (r.monthEnd ?? 'clamp') === 'clamp' && day === ld : day === r.byMonthDay;
        } else if (dow(d) === r.byWeekday![0]) {
          hit = r.nth === -1 ? day + 7 > lastDay(y, m) : Math.ceil(day / 7) === r.nth;
        }
      }
    }
    if (!hit) continue;
    yield d;
    if (r.count !== undefined && ++produced >= r.count) return;
  }
}

export function expand(rule: Rule, o: ExpandOptions): string[] {
  validate(rule);
  const from = num(o.from); const to = num(o.to);
  if (to < from) throw new RangeError('to must not be before from');
  if (to - num(rule.start) > MAX_SPAN_DAYS) throw new RangeError(`開始日から ${MAX_SPAN_DAYS} 日を超える期間は展開できません`);
  const ex = new Set(rule.exdates ?? []);
  const policy = o.onOff ?? 'keep';
  const out = new Set<number>();
  // next / previous で期間の外から入ってくる日があるため、前後 14 日を余分に見る
  for (const d0 of base(rule, to + 14)) {
    let d = d0;
    if (o.isOff && policy !== 'keep' && o.isOff(str(d))) {
      if (policy === 'skip') continue;
      const step = policy === 'next' ? 1 : -1; let i = 0;
      while (o.isOff(str(d))) { d += step; if (++i > 14) throw new RangeError('営業日が見つかりません（休業日が 15 日続きます）'); }
    }
    if (ex.has(str(d0)) || ex.has(str(d))) continue;
    if (d >= from && d <= to) out.add(d);
  }
  return [...out].sort((a, b) => a - b).map(str);
}

/** その日が規則の日か（除外・休業の処理を含む）。 */
export const occursOn = (rule: Rule, date: string, o: Omit<ExpandOptions, 'from' | 'to'> = {}): boolean => expand(rule, { ...o, from: date, to: date }).length > 0;
