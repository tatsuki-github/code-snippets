/** 5 フィールド cron 式（分 時 日 月 曜日）のパースと次回実行時刻の計算。*, 範囲(1-5), 刻み(*\/15, 1-30/5), リスト(1,15)に対応。 */
export type CronSchedule = { minute: number[]; hour: number[]; dom: number[]; month: number[]; dow: number[]; domAny: boolean; dowAny: boolean };

function field(src: string, min: number, max: number, name: string, names?: string[]): number[] {
  const out = new Set<number>();
  for (const part of src.split(',')) {
    const parts = part.split('/');
    const [range = '', stepText] = parts;
    const step = stepText === undefined ? 1 : Number(stepText);
    if (parts.length > 2 || (stepText !== undefined && !/^\d+$/.test(stepText)) ||
        !Number.isSafeInteger(step) || step < 1) throw new SyntaxError(`invalid step in ${name}: ${part}`);
    const num = (t: string) => {
      const idx = names ? names.indexOf(t.toUpperCase()) : -1;
      const n = idx >= 0 ? idx + min : /^\d+$/.test(t) ? Number(t) : NaN;
      if (!Number.isInteger(n) || n < min || n > max) throw new SyntaxError(`invalid value in ${name}: ${t}`);
      return n;
    };
    let lo: number, hi: number;
    if (range === '*') [lo, hi] = [min, max];
    else if (range.includes('-')) {
      const values = range.split('-');
      if (values.length !== 2) throw new SyntaxError(`invalid range in ${name}: ${part}`);
      const [a, b] = values;
      [lo, hi] = [num(a), num(b)];
      if (lo > hi) throw new SyntaxError(`invalid range in ${name}: ${part}`);
    } else {
      lo = num(range);
      hi = stepText === undefined ? lo : max;
    }
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return [...out].sort((a, b) => a - b);
}

export function parseCron(expr: string): CronSchedule {
  const f = expr.trim().split(/\s+/);
  if (f.length !== 5) throw new SyntaxError('cron expression must have 5 fields');
  const dowValues = field(f[4]!, 0, 7, 'day-of-week', ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']);
  return {
    minute: field(f[0]!, 0, 59, 'minute'),
    hour: field(f[1]!, 0, 23, 'hour'),
    dom: field(f[2]!, 1, 31, 'day-of-month'),
    month: field(f[3]!, 1, 12, 'month', ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']),
    dow: [...new Set(dowValues.map((d) => d % 7))].sort((a, b) => a - b), // 7 は日曜(0)
    domAny: f[2]!.startsWith('*'),
    dowAny: f[4]!.startsWith('*'),
  };
}

/** from より後の次回実行時刻。タイムゾーンは実行環境のローカル時刻（サーバーを UTC にするか、utc:true で UTC 基準にする）。最大 8 年先まで探索し、無ければ null。 */
export function nextRun(expr: string | CronSchedule, from: Date = new Date(), o: { utc?: boolean } = {}): Date | null {
  const s = typeof expr === 'string' ? parseCron(expr) : expr;
  const utc = o.utc ?? false;
  const get = (d: Date) => (utc ? { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), w: d.getUTCDay() } : { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), w: d.getDay() });
  const make = (y: number, mo: number, d: number, h: number, mi: number) => (utc ? new Date(Date.UTC(y, mo - 1, d, h, mi)) : new Date(y, mo - 1, d, h, mi));
  const time = from.getTime();
  if (!Number.isFinite(time)) throw new RangeError('invalid cron date');
  const start = get(new Date((Math.floor(time / 60_000) + 1) * 60_000)); // 次の分の頭から
  let cursor = make(start.y, start.mo, start.d, 0, 0);
  for (let i = 0; i < 366 * 8; i++, cursor = make(get(cursor).y, get(cursor).mo, get(cursor).d + 1, 0, 0)) {
    const c = get(cursor);
    if (!s.month.includes(c.mo)) continue;
    const domOk = s.dom.includes(c.d), dowOk = s.dow.includes(c.w);
    const dayOk = s.domAny || s.dowAny ? domOk && dowOk : domOk || dowOk; // 両方指定時は OR（標準 cron の挙動）
    if (!dayOk) continue;
    const first = i === 0;
    for (const h of s.hour) for (const mi of s.minute) {
      if (first && (h < start.h || (h === start.h && mi < start.mi))) continue;
      const cand = make(c.y, c.mo, c.d, h, mi);
      if (get(cand).d === c.d && get(cand).h === h) return cand; // 夏時間で存在しない時刻をスキップ
    }
  }
  return null;
}
