/**
 * 年度・四半期・ISO 週の計算（会計年度が 4 月始まりでも 10 月始まりでも）。日付は 'YYYY-MM-DD' の文字列で、タイムゾーンに依存しない。
 * 年度は「始まる年」で呼ぶ（2026 年 4 月〜2027 年 3 月 = 2026 年度）。外部ライブラリ不要。
 */
const pad = (n: number) => String(n).padStart(2, '0');
function parse(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new RangeError(`日付は YYYY-MM-DD で指定してください: ${s}`);
  const [y, mo, d] = [+m[1]!, +m[2]!, +m[3]!];
  if (mo < 1 || mo > 12 || d < 1 || d > dim(y, mo)) throw new RangeError(`存在しない日付です: ${s}`);
  return { y, mo, d };
}
const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const fmt = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
function checkStart(startMonth: number) {
  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12) throw new RangeError('startMonth は 1〜12 にしてください');
}

/** その日が属する年度（始まる年）。startMonth=4 なら 2027-03-31 は 2026 年度 */
export function fiscalYear(date: string, startMonth = 4): number {
  checkStart(startMonth);
  const { y, mo } = parse(date);
  return mo >= startMonth ? y : y - 1;
}
/** 四半期（1〜4）と、年度内の月番号（1〜12） */
export function fiscalQuarter(date: string, startMonth = 4): { fiscalYear: number; quarter: 1 | 2 | 3 | 4; monthInYear: number } {
  checkStart(startMonth);
  const { mo } = parse(date);
  const monthInYear = ((mo - startMonth + 12) % 12) + 1;
  return { fiscalYear: fiscalYear(date, startMonth), quarter: (Math.ceil(monthInYear / 3) as 1 | 2 | 3 | 4), monthInYear };
}
/** 年度の開始日・終了日 */
export function fiscalYearRange(fy: number, startMonth = 4): { start: string; end: string } {
  checkStart(startMonth);
  const endMonth = ((startMonth + 10) % 12) + 1; // 開始月の 11 か月後
  const endYear = startMonth === 1 ? fy : fy + 1;
  return { start: fmt(fy, startMonth, 1), end: fmt(endYear, endMonth, dim(endYear, endMonth)) };
}
/** 四半期の開始日・終了日 */
export function quarterRange(fy: number, quarter: 1 | 2 | 3 | 4, startMonth = 4): { start: string; end: string } {
  checkStart(startMonth);
  if (![1, 2, 3, 4].includes(quarter)) throw new RangeError('quarter は 1〜4 にしてください');
  const first = startMonth - 1 + (quarter - 1) * 3; // 0 始まりの通算月
  const sy = fy + Math.floor(first / 12), sm = (first % 12) + 1;
  const last = first + 2, ey = fy + Math.floor(last / 12), em = (last % 12) + 1;
  return { start: fmt(sy, sm, 1), end: fmt(ey, em, dim(ey, em)) };
}
/** 「2026年度 第1四半期」 */
export const fiscalLabel = (date: string, startMonth = 4) => {
  const q = fiscalQuarter(date, startMonth);
  return `${q.fiscalYear}年度 第${q.quarter}四半期`;
};

/** ISO 8601 の週番号（月曜始まり・その年の最初の木曜を含む週が第 1 週）。年末年始は前後の年の週になりうる */
export function isoWeek(date: string): { year: number; week: number; weekday: number } {
  const { y, mo, d } = parse(date);
  const t = new Date(Date.UTC(y, mo - 1, d));
  const weekday = t.getUTCDay() || 7; // 月 1 … 日 7
  t.setUTCDate(t.getUTCDate() + 4 - weekday); // その週の木曜
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - yearStart) / 86_400_000 + 1) / 7), weekday };
}
/** ISO 週の月曜日の日付 */
export function isoWeekStart(year: number, week: number): string {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * 86_400_000 + (week - 1) * 7 * 86_400_000);
  return fmt(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate());
}
