/**
 * 定期便（サブスクリプション商品の定期購入）の配送サイクル。毎週・毎月の周期から出荷日を決め、スキップ・一時停止・変更の締切・回数に応じた割引を扱う純粋関数。
 * - scheduleDate: k 回目（0 始まり）の名目の日。基準日（anchor）から数えるので、月末の補正（31 日 → 2 月は 28 日）や休業日のずらしで以降の日付がずれ込まない
 * - shipDate: 名目の日が出荷できない日（日曜・祝日・年末年始）なら次の出荷日へ
 * - upcoming: これからの予定（出荷日・名目の日）。スキップした回と一時停止の期間の回は status で区別して返す
 * - canChange: 変更（スキップ・内容変更）の締切。出荷日の cutoffDays 出荷日前の日の終わりまで
 * - tierDiscount: n 回目の注文に適用する割引率（回数に応じて段階的）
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
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export type Plan = { /** 最初の名目の日（これを基準に数える）。 */ anchor: string; /** 周期（1〜52 週、または 1〜24 か月ごと）。 */ every: number; unit: 'week' | 'month' };
export function checkPlan(plan: Plan): void {
  num(plan.anchor);
  const max = plan.unit === 'week' ? 52 : plan.unit === 'month' ? 24 : 0;
  if (!Number.isInteger(plan.every) || plan.every < 1 || plan.every > max) throw new RangeError('every must be 1..52 (week) or 1..24 (month)');
}

/** k 回目（0 始まり）の名目の日。 */
export function scheduleDate(plan: Plan, k: number): string {
  checkPlan(plan);
  if (!Number.isInteger(k) || k < 0 || k > 10_000) throw new RangeError('k must be a non-negative integer');
  if (plan.unit === 'week') return str(num(plan.anchor) + 7 * plan.every * k);
  const [y, m, d] = plan.anchor.split('-').map(Number) as [number, number, number];
  const idx = y * 12 + (m - 1) + plan.every * k;
  const ny = Math.floor(idx / 12); const nm = (idx % 12) + 1;
  return `${pad(ny, 4)}-${pad(nm)}-${pad(Math.min(d, new Date(Date.UTC(ny, nm, 0)).getUTCDate()))}`;
}

/** 名目の日が出荷できなければ、次の出荷日（既定。adjust: 'previous' で前の出荷日）。14 日探して無ければ例外。 */
export function shipDate(nominal: string, isShippable: (date: string) => boolean, adjust: 'next' | 'previous' = 'next'): string {
  const base = num(nominal); const step = adjust === 'previous' ? -1 : 1;
  for (let i = 0; i <= 14; i++) { const d = str(base + step * i); if (isShippable(d)) return d; }
  throw new RangeError('出荷日が見つかりません（出荷できない日が 15 日続きます）');
}

export type Window = { from: string; to: string };
export type Upcoming = { index: number; nominal: string; ship: string; status: 'scheduled' | 'skipped' | 'paused' };
export type UpcomingOptions = { isShippable: (date: string) => boolean; /** スキップした回の名目の日。 */ skipped?: readonly string[]; /** 一時停止の期間（名目の日がこの期間に入る回は paused）。 */ paused?: readonly Window[]; adjust?: 'next' | 'previous' };
/** 出荷日が from 以降の回を、count 件（スキップ・停止も数える）返す。 */
export function upcoming(plan: Plan, from: string, count: number, o: UpcomingOptions): Upcoming[] {
  checkPlan(plan);
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new RangeError('count must be 1..500');
  const f = num(from);
  const skipped = new Set(o.skipped ?? []);
  const paused = (o.paused ?? []).map((w) => { if (num(w.to) < num(w.from)) throw new RangeError('paused window is reversed'); return [num(w.from), num(w.to)] as const; });
  const out: Upcoming[] = [];
  for (let k = 0; out.length < count; k++) {
    if (k > 100_000) throw new RangeError('too many iterations');
    const nominal = scheduleDate(plan, k);
    const ship = shipDate(nominal, o.isShippable, o.adjust);
    if (num(ship) < f) continue;
    const n = num(nominal);
    out.push({ index: k, nominal, ship, status: skipped.has(nominal) ? 'skipped' : paused.some(([a, b]) => n >= a && n <= b) ? 'paused' : 'scheduled' });
  }
  return out;
}

/** 変更の締切: 出荷日の cutoffDays 出荷日前（出荷できる日で数える）の日の終わりまで。today が締切の日以前なら true。 */
export function canChange(ship: string, today: string, o: { cutoffDays: number; isShippable: (date: string) => boolean }): { ok: boolean; deadline: string } {
  if (!Number.isInteger(o.cutoffDays) || o.cutoffDays < 0 || o.cutoffDays > 60) throw new RangeError('cutoffDays must be 0..60');
  let d = num(ship); let left = o.cutoffDays; let guard = 0;
  while (left > 0) { d -= 1; if (++guard > 400) throw new RangeError('締切の日が見つかりません'); if (o.isShippable(str(d))) left--; }
  return { ok: num(today) <= d, deadline: str(d) };
}

export type Tier = { /** この注文回数（1 始まり）から。 */ from: number; pct: number };
/** n 回目（1 始まり）の注文の割引率（%）。from が最も大きい該当の段。該当なしは 0。 */
export function tierDiscount(orderNo: number, tiers: readonly Tier[]): number {
  if (!Number.isInteger(orderNo) || orderNo < 1) throw new RangeError('orderNo must be an integer >= 1');
  let best: Tier | undefined;
  for (const t of tiers) {
    if (!Number.isInteger(t.from) || t.from < 1 || !(t.pct >= 0 && t.pct <= 100)) throw new RangeError('invalid tier');
    if (t.from <= orderNo && (!best || t.from > best.from)) best = t;
  }
  return best?.pct ?? 0;
}
