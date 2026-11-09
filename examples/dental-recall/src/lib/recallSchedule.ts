/**
 * 定期検診・リコールの管理（歯科医院・美容室・整備工場など「前回の来院から一定期間後に再来院を促す」業種）。
 * - nextRecall: 前回の来院日から n か月後の目安日（月末は月末にそろえる: 8/31 の 6 か月後は 2/28）。休診日なら次の診療日へ
 * - recallStatus: 目安日と今日から状態を返す。not_yet（まだ）・remind（案内の時期）・due（目安日〜猶予）・overdue（過ぎた）・lapsed（長期未来院で案内を止める）
 * - contactPlan: 案内をいつ送れるか。案内の解禁（目安日の n 日前）・前回の連絡からの最低間隔・回数の上限・連絡拒否・失効を踏まえる
 * 日付は 'YYYY-MM-DD'（日本時間の暦の日付）。
 */
const DAY = 86_400_000;
const num = (s: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
};
const str = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** n か月後の同じ日（無ければ月末）。 */
export function addMonthsClamped(date: string, months: number): string {
  if (!Number.isInteger(months) || Math.abs(months) > 1200) throw new RangeError('months must be an integer');
  num(date);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const idx = y * 12 + (m - 1) + months;
  const ny = Math.floor(idx / 12); const nm = (idx % 12 + 12) % 12 + 1;
  return `${pad(ny, 4)}-${pad(nm)}-${pad(Math.min(d, lastDay(ny, nm)))}`;
}

export function nextRecall(lastVisit: string, months: number, isOpen: (date: string) => boolean, o: { adjust?: 'next' | 'previous' } = {}): string {
  if (!Number.isInteger(months) || months < 1 || months > 120) throw new RangeError('months must be 1..120');
  const step = o.adjust === 'previous' ? -1 : 1;
  const base = num(addMonthsClamped(lastVisit, months));
  for (let i = 0; i <= 14; i++) { const d = str(base + step * i); if (isOpen(d)) return d; }
  throw new RangeError('診療日が見つかりません（休診日が 15 日続きます）');
}

export type RecallState = 'not_yet' | 'remind' | 'due' | 'overdue' | 'lapsed';
export type StatusOptions = { /** 目安日の何日前から案内の時期か。既定 14。 */ remindDays?: number; /** 目安日からの猶予日数（この間は due）。既定 14。 */ graceDays?: number; /** 目安日からこの月数を過ぎたら失効。既定 12。 */ lapseMonths?: number };
export function recallStatus(due: string, today: string, o: StatusOptions = {}): { state: RecallState; daysUntil: number } {
  const remind = o.remindDays ?? 14; const grace = o.graceDays ?? 14; const lapse = o.lapseMonths ?? 12;
  for (const [k, v] of [['remindDays', remind], ['graceDays', grace], ['lapseMonths', lapse]] as const) if (!Number.isInteger(v) || v < 0 || v > 1200) throw new RangeError(`${k} must be a non-negative integer`);
  const d = num(due); const t = num(today);
  const daysUntil = d - t;
  let state: RecallState;
  if (t < d - remind) state = 'not_yet';
  else if (t < d) state = 'remind';
  else if (t <= d + grace) state = 'due';
  else if (t <= num(addMonthsClamped(due, lapse))) state = 'overdue';
  else state = 'lapsed';
  return { state, daysUntil };
}

export type ContactOptions = StatusOptions & { /** 前回の連絡からあける最低日数。既定 14。 */ minGapDays?: number; /** 1 回のリコールで連絡してよい回数。既定 3。 */ maxAttempts?: number; /** 連絡を望まない患者。 */ optOut?: boolean };
export type ContactPlan = { contactable: boolean; /** 次に連絡してよい最も早い日（contactable のとき）。 */ on: string | null; reason?: 'opt_out' | 'max_attempts' | 'lapsed' | 'already_visited'; attempts: number };
/**
 * 次に案内を送れる日。contacts は過去の連絡日。lastVisit は来院済みかの判定（目安日の案内の起点以降に来院していれば不要）に使う。
 */
export function contactPlan(due: string, today: string, contacts: readonly string[], o: ContactOptions & { lastVisit?: string } = {}): ContactPlan {
  const remind = o.remindDays ?? 14; const gap = o.minGapDays ?? 14; const max = o.maxAttempts ?? 3;
  if (!Number.isInteger(gap) || gap < 0 || !Number.isInteger(max) || max < 1) throw new RangeError('minGapDays / maxAttempts are invalid');
  const start = num(due) - remind; // この日から案内できる
  const mine = contacts.map(num).filter((c) => c >= start).sort((a, b) => a - b); // 今回のリコールに対する連絡だけ数える
  const base = { attempts: mine.length };
  if (o.lastVisit !== undefined && num(o.lastVisit) >= start) return { ...base, contactable: false, on: null, reason: 'already_visited' };
  if (o.optOut) return { ...base, contactable: false, on: null, reason: 'opt_out' };
  if (recallStatus(due, today, o).state === 'lapsed') return { ...base, contactable: false, on: null, reason: 'lapsed' };
  if (mine.length >= max) return { ...base, contactable: false, on: null, reason: 'max_attempts' };
  const earliest = Math.max(start, num(today), mine.length ? mine[mine.length - 1]! + gap : -Infinity);
  return { ...base, contactable: true, on: str(earliest) };
}
