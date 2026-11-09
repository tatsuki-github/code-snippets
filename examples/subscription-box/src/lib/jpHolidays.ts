/** 日本の祝日判定・営業日計算（2003〜2099 年）。日付は 'YYYY-MM-DD' 文字列で扱い、タイムゾーンの影響を受けない。 */
export type DateStr = string;
const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (y: number, m: number, d: number): DateStr => `${y}-${pad(m)}-${pad(d)}`;
function parse(s: DateStr): { y: number; m: number; d: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new RangeError(`invalid date: ${s}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) throw new RangeError(`invalid date: ${s}`);
  return { y, m: mo, d };
}
const dow = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=日
export function addDays(s: DateStr, n: number): DateStr {
  const { y, m, d } = parse(s);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
/**
 * n か月後（負数で前）の同じ日。その月に同じ日が無ければ月末にそろえる（1/31 の 1 か月後は 2/28、閏年は 2/29）。
 * Date#setMonth は 1/31 + 1 か月を 3/3 にしてしまうため、資格・契約の有効期限の計算にはこちらを使う。
 */
export function addMonths(s: DateStr, n: number): DateStr {
  if (!Number.isInteger(n)) throw new RangeError('n must be an integer');
  const { y, m, d } = parse(s);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const ty = first.getUTCFullYear(), tm = first.getUTCMonth() + 1;
  return fmt(ty, tm, Math.min(d, new Date(Date.UTC(ty, tm, 0)).getUTCDate()));
}
/** 時刻を日本時間の暦の日付（'YYYY-MM-DD'）にする。UTC の日付で判定すると、日本時間の 0〜9 時が前日になる。 */
export const toJstDate = (t: Date): DateStr => new Date(t.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
/** その月の第 n 月曜日の日付（1..31）。 */
function nthMonday(y: number, m: number, n: number): number {
  const first = 1 + ((8 - dow(y, m, 1)) % 7); // 最初の月曜（1日が月曜なら 1）
  return first + (n - 1) * 7;
}
const springEquinox = (y: number) => Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
const autumnEquinox = (y: number) => Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));

/** 振替休日・国民の休日を含まない「本来の祝日」。 */
function baseHolidays(y: number): Map<DateStr, string> {
  if (y < 2003 || y > 2099) throw new RangeError('supported years: 2003-2099');
  const h = new Map<DateStr, string>();
  const set = (m: number, d: number, name: string) => h.set(fmt(y, m, d), name);
  set(1, 1, '元日');
  set(1, nthMonday(y, 1, 2), '成人の日');
  set(2, 11, '建国記念の日');
  if (y >= 2020) set(2, 23, '天皇誕生日');
  else if (y <= 2018) set(12, 23, '天皇誕生日');
  set(3, springEquinox(y), '春分の日');
  set(4, 29, y >= 2007 ? '昭和の日' : 'みどりの日');
  set(5, 3, '憲法記念日');
  if (y >= 2007) set(5, 4, 'みどりの日');
  set(5, 5, 'こどもの日');
  if (y === 2020) set(7, 23, '海の日');
  else if (y === 2021) set(7, 22, '海の日');
  else set(7, nthMonday(y, 7, 3), '海の日');
  if (y >= 2016) set(8, y === 2020 ? 10 : y === 2021 ? 8 : 11, '山の日');
  set(9, nthMonday(y, 9, 3), '敬老の日');
  set(9, autumnEquinox(y), '秋分の日');
  if (y === 2020) set(7, 24, 'スポーツの日');
  else if (y === 2021) set(7, 23, 'スポーツの日');
  else set(10, nthMonday(y, 10, 2), y >= 2020 ? 'スポーツの日' : '体育の日');
  set(11, 3, '文化の日');
  set(11, 23, '勤労感謝の日');
  if (y === 2019) {
    set(4, 30, '休日（国民の休日）');
    set(5, 1, '天皇の即位の日');
    set(5, 2, '休日（国民の休日）');
    set(10, 22, '即位礼正殿の儀');
  }
  return h;
}

const cache = new Map<number, Map<DateStr, string>>();
function holidaysOf(y: number): Map<DateStr, string> {
  const hit = cache.get(y);
  if (hit) return hit;
  const base = baseHolidays(y);
  const all = new Map(base);
  const baseDates = [...all.keys()].sort();
  // 国民の休日: 前日と翌日がともに祝日である平日（日曜を除く）
  for (let m = 1; m <= 12; m++) {
    for (let d = 1; d <= 31; d++) {
      let date: DateStr;
      try {
        date = fmt(y, m, d);
        parse(date);
      } catch {
        continue;
      }
      if (all.has(date) || dow(y, m, d) === 0) continue;
      if (base.has(addDays(date, -1)) && base.has(addDays(date, 1))) all.set(date, '国民の休日');
    }
  }
  // 振替休日: 日曜の祝日の翌日以降で最初の「祝日でない日」
  for (const date of baseDates) {
    const p = parse(date);
    if (dow(p.y, p.m, p.d) !== 0) continue;
    let next = addDays(date, 1);
    while (all.has(next)) next = addDays(next, 1);
    all.set(next, '振替休日');
  }
  cache.set(y, all);
  return all;
}

/** 祝日なら名称、そうでなければ null。 */
export function getHoliday(date: DateStr): string | null {
  const { y } = parse(date);
  return holidaysOf(y).get(date) ?? null;
}
export const isHoliday = (date: DateStr) => getHoliday(date) !== null;
export function listHolidays(year: number): { date: DateStr; name: string }[] {
  return [...holidaysOf(year)].map(([date, name]) => ({ date, name })).sort((a, b) => a.date.localeCompare(b.date));
}

export type BusinessDayOptions = { extraHolidays?: readonly DateStr[]; yearEnd?: boolean }; // yearEnd: 12/29〜1/3 を休業日にする
export function isBusinessDay(date: DateStr, o: BusinessDayOptions = {}): boolean {
  // Array#filter / map に直接渡すと第 2 引数に添字（数）が入る。オプションとして読めない値は既定として扱う
  if (typeof o !== 'object' || o === null) o = {};
  const { y, m, d } = parse(date);
  const w = dow(y, m, d);
  if (w === 0 || w === 6 || isHoliday(date) || o.extraHolidays?.includes(date)) return false;
  if (o.yearEnd && ((m === 12 && d >= 29) || (m === 1 && d <= 3))) return false;
  return true;
}
/** n 営業日後（負数で前）。n=0 は当日が営業日でなければ直後の営業日。 */
export function addBusinessDays(date: DateStr, n: number, o: BusinessDayOptions = {}): DateStr {
  if (!Number.isInteger(n)) throw new RangeError('n must be an integer');
  const step = n < 0 ? -1 : 1;
  let cur = date;
  if (n === 0) {
    while (!isBusinessDay(cur, o)) cur = addDays(cur, 1);
    return cur;
  }
  for (let left = Math.abs(n); left > 0; ) {
    cur = addDays(cur, step);
    if (isBusinessDay(cur, o)) left--;
  }
  return cur;
}
/** 月末日（営業日に補正する場合は direction で前倒し/後ろ倒し）。支払期日計算などに使う。 */
export function endOfMonth(year: number, month: number, adjust?: 'previous' | 'next', o: BusinessDayOptions = {}): DateStr {
  let cur = fmt(year, month, new Date(Date.UTC(year, month, 0)).getUTCDate());
  if (adjust) while (!isBusinessDay(cur, o)) cur = addDays(cur, adjust === 'next' ? 1 : -1);
  return cur;
}
