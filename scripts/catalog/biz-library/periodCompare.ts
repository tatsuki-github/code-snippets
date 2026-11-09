/**
 * 期間の比較と集計（日報・売上ダッシュボード）。前年同曜日／前年同日／前月同日／前週との対応づけ、増減率、週・月・四半期（会計年度）への集計、日報の未提出の検出。
 * - alignedPrior: 比較する日を決める。'yoy-weekday' = 364 日前（同じ曜日）、'yoy-date' = 1 年前の同じ月日（2/29 は 2/28）、'mom' = 1 か月前の同じ日（無ければ月末）、'wow' = 7 日前
 * - growth: 増減と増減率（小数 1 桁、四捨五入）。前の値が 0 なら率は null（0 で割らない）
 * - rollup: 日次の値を 週（月曜はじまり）／月／四半期（会計年度の開始月から 3 か月ごと）に集計。合計・日数・日あたり平均
 * - missingDays: 提出すべき日（営業日）のうち提出が無かった日
 * 日付は 'YYYY-MM-DD'（日本時間の暦の日付）。金額・件数は有限の数。
 */
const DAY = 86_400_000;
function dayNum(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
}
const dateOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export type Mode = 'yoy-weekday' | 'yoy-date' | 'mom' | 'wow';
export function alignedPrior(date: string, mode: Mode): string {
  const n = dayNum(date);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  switch (mode) {
    case 'yoy-weekday': return dateOf(n - 364);
    case 'wow': return dateOf(n - 7);
    case 'yoy-date': return `${pad(y - 1, 4)}-${pad(m)}-${pad(Math.min(d, lastDay(y - 1, m)))}`;
    case 'mom': { const pm = m === 1 ? 12 : m - 1; const py = m === 1 ? y - 1 : y; return `${pad(py, 4)}-${pad(pm)}-${pad(Math.min(d, lastDay(py, pm)))}`; }
  }
}

export function growth(current: number, previous: number): { diff: number; pct: number | null } {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) throw new RangeError('values must be finite numbers');
  const diff = current - previous;
  if (previous === 0) return { diff, pct: null };
  // 負の値どうしの比較でも、増えたら正の率になるよう、前の値の絶対値で割る
  return { diff, pct: Math.round((diff / Math.abs(previous)) * 1000) / 10 };
}

export type Daily = { date: string; value: number };
export type Bucket = { key: string; from: string; to: string; total: number; days: number; average: number };
/** 週（月曜はじまり）の開始日。 */
export const weekStart = (date: string): string => { const n = dayNum(date); return dateOf(n - ((new Date(n * DAY).getUTCDay() + 6) % 7)); };
/** 会計年度の開始月（1〜12）から数えた四半期の ID（例 'FY2026-Q3'。年度名は開始年）。 */
export function fiscalQuarter(date: string, fiscalStartMonth = 4): { fy: number; quarter: number; key: string } {
  dayNum(date);
  if (!Number.isInteger(fiscalStartMonth) || fiscalStartMonth < 1 || fiscalStartMonth > 12) throw new RangeError('fiscalStartMonth must be 1-12');
  const y = Number(date.slice(0, 4)); const m = Number(date.slice(5, 7));
  const fy = m >= fiscalStartMonth ? y : y - 1;
  const idx = (m - fiscalStartMonth + 12) % 12;
  const quarter = Math.floor(idx / 3) + 1;
  return { fy, quarter, key: `FY${fy}-Q${quarter}` };
}

/** 同じ日の値が複数あれば合計する。結果はキーの順（時系列）。 */
export function rollup(daily: readonly Daily[], by: 'week' | 'month' | 'quarter', o: { fiscalStartMonth?: number } = {}): Bucket[] {
  const sums = new Map<string, { from: string; to: string; total: number; dates: Set<string> }>();
  for (const d of daily) {
    if (!Number.isFinite(d.value)) throw new RangeError('values must be finite numbers');
    dayNum(d.date);
    let key: string; let from: string; let to: string;
    if (by === 'week') { from = weekStart(d.date); to = dateOf(dayNum(from) + 6); key = from; }
    else if (by === 'month') { const y = Number(d.date.slice(0, 4)); const m = Number(d.date.slice(5, 7)); key = d.date.slice(0, 7); from = `${key}-01`; to = `${key}-${pad(lastDay(y, m))}`; }
    else {
      const q = fiscalQuarter(d.date, o.fiscalStartMonth ?? 4); key = q.key;
      const sm = o.fiscalStartMonth ?? 4; const startM0 = (sm - 1) + (q.quarter - 1) * 3; const sy = q.fy + Math.floor(startM0 / 12); const smm = (startM0 % 12) + 1;
      const endM0 = startM0 + 2; const ey = q.fy + Math.floor(endM0 / 12); const emm = (endM0 % 12) + 1;
      from = `${pad(sy, 4)}-${pad(smm)}-01`; to = `${pad(ey, 4)}-${pad(emm)}-${pad(lastDay(ey, emm))}`;
    }
    const s = sums.get(key) ?? sums.set(key, { from, to, total: 0, dates: new Set() }).get(key)!;
    s.total += d.value; s.dates.add(d.date);
  }
  return [...sums].sort((a, b) => (a[1].from < b[1].from ? -1 : 1)).map(([key, s]) => ({ key, from: s.from, to: s.to, total: s.total, days: s.dates.size, average: s.dates.size ? s.total / s.dates.size : 0 }));
}

/** from〜to（両端を含む）の営業日のうち、提出された日が無いもの。 */
export function missingDays(submitted: readonly string[], from: string, to: string, isBusinessDay: (date: string) => boolean): string[] {
  const a = dayNum(from); const b = dayNum(to);
  if (b < a) throw new RangeError('to must not be before from');
  const have = new Set(submitted.map((s) => { dayNum(s); return s; }));
  const out: string[] = [];
  for (let n = a; n <= b; n++) { const d = dateOf(n); if (isBusinessDay(d) && !have.has(d)) out.push(d); }
  return out;
}
