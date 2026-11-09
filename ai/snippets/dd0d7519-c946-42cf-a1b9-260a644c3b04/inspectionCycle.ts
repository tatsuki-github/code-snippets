/**
 * 定期点検の周期管理（橋・トンネル・信号機・消防設備・エレベーター・車両）。次回の期限、点検結果の判定による周期の短縮、期限の状態、作業の平準化。
 * - nextDue: 前回の期限と実施日から次回の期限。期限内（前倒しの許容内を含む）に実施したら前回の期限から数える（毎回の遅れ・前倒しで周期がずれない）。
 *   期限を過ぎて実施したら、または許容より早く実施したら、実施日から数える。月末は月末にそろえる
 * - dueAfterInspection: 判定（A 異常なし・B 経過観察・C 要補修・S 緊急）による周期の短縮を含めた次回の期限。C は周期の半分（最短 1 か月）、S は followUpDays 日後に再点検
 * - dueStatus: 期限までの日数と状態（ok・soon・overdue）
 * - planWork: 期限の近い順に、実施できる期間（期限の earlyDays 日前〜期限）のうち 1 日あたりの上限に空きのある最も早い稼働日へ割り当てる。期限までに入りきらない分は overflow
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
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function addMonthsClamped(date: string, months: number): string {
  if (!Number.isInteger(months) || Math.abs(months) > 1200) throw new RangeError('months must be an integer');
  num(date);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const idx = y * 12 + (m - 1) + months;
  const ny = Math.floor(idx / 12); const nm = (idx % 12 + 12) % 12 + 1;
  return `${pad(ny, 4)}-${pad(nm)}-${pad(Math.min(d, lastDay(ny, nm)))}`;
}
const checkMonths = (months: number) => { if (!Number.isInteger(months) || months < 1 || months > 600) throw new RangeError('months must be 1..600'); };

export type DueKind = 'on_time' | 'early' | 'late';
export function nextDue(prevDue: string, doneOn: string, months: number, o: { earlyDays?: number } = {}): { due: string; kind: DueKind } {
  checkMonths(months);
  const early = o.earlyDays ?? 30;
  if (!Number.isInteger(early) || early < 0 || early > 366) throw new RangeError('earlyDays must be 0..366');
  const p = num(prevDue); const d = num(doneOn);
  if (d > p) return { due: addMonthsClamped(doneOn, months), kind: 'late' };
  if (d < p - early) return { due: addMonthsClamped(doneOn, months), kind: 'early' };
  return { due: addMonthsClamped(prevDue, months), kind: 'on_time' };
}

export type Grade = 'A' | 'B' | 'C' | 'S';
export type GradeOptions = { earlyDays?: number; /** S 判定の再点検までの日数。既定 14。 */ followUpDays?: number };
export function dueAfterInspection(prevDue: string, doneOn: string, months: number, grade: Grade, o: GradeOptions = {}): { due: string; kind: DueKind; reason: 'normal' | 'shortened' | 'follow_up' } {
  if (!['A', 'B', 'C', 'S'].includes(grade)) throw new RangeError('grade must be A, B, C or S');
  const base = nextDue(prevDue, doneOn, months, o);
  if (grade === 'S') {
    const f = o.followUpDays ?? 14;
    if (!Number.isInteger(f) || f < 1 || f > 366) throw new RangeError('followUpDays must be 1..366');
    const due = str(num(doneOn) + f);
    return { due: due < base.due ? due : base.due, kind: base.kind, reason: 'follow_up' };
  }
  if (grade === 'C') {
    const shortened = addMonthsClamped(doneOn, Math.max(1, Math.floor(months / 2)));
    return shortened < base.due ? { due: shortened, kind: base.kind, reason: 'shortened' } : { ...base, reason: 'normal' };
  }
  return { ...base, reason: 'normal' };
}

export type DueState = 'ok' | 'soon' | 'overdue';
export function dueStatus(due: string, today: string, soonDays = 30): { state: DueState; daysUntil: number } {
  if (!Number.isInteger(soonDays) || soonDays < 0) throw new RangeError('soonDays must be a non-negative integer');
  const daysUntil = num(due) - num(today);
  return { state: daysUntil < 0 ? 'overdue' : daysUntil <= soonDays ? 'soon' : 'ok', daysUntil };
}

export type WorkItem = { id: string; due: string; /** 重いほど 1 日の枠を多く使う（既定 1）。 */ load?: number };
export type PlanOptions = { from: string; capacityPerDay: number; isWorkday: (date: string) => boolean; /** 期限の何日前から実施してよいか（既定 30）。 */ earlyDays?: number };
export type Planned = { id: string; due: string; planned: string | null; /** 期限までに枠が無く、期限を過ぎる（または割り当て不能）。 */ overflow: boolean; plannedLate?: string };
/**
 * 作業の平準化。期限の近い順（同じ期限は id 順）に、max(from, 期限 − earlyDays) 以降の稼働日で枠に空きのある最初の日へ入れる。
 * 期限までに入らない作業は、期限を過ぎてでも最初に空く日（plannedLate）を示し、overflow にする。
 */
export function planWork(items: readonly WorkItem[], o: PlanOptions): Planned[] {
  if (!Number.isFinite(o.capacityPerDay) || o.capacityPerDay <= 0) throw new RangeError('capacityPerDay must be positive');
  const early = o.earlyDays ?? 30;
  if (!Number.isInteger(early) || early < 0 || early > 366) throw new RangeError('earlyDays must be 0..366');
  if (items.length > 5000) throw new RangeError('too many items');
  const from = num(o.from);
  const used = new Map<number, number>();
  const ids = new Set<string>();
  const sorted = items.map((it) => { if (ids.has(it.id)) throw new RangeError(`duplicate id: ${it.id}`); ids.add(it.id); const load = it.load ?? 1; if (!(load > 0) || load > o.capacityPerDay) throw new RangeError(`${it.id}: load must be > 0 and within capacityPerDay`); return { ...it, load, d: num(it.due) }; })
    .sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  const out = new Map<string, Planned>();
  for (const it of sorted) {
    let day = Math.max(from, it.d - early); let guard = 0; let placed: number | null = null; let late: number | null = null;
    for (; guard < 1500; day++, guard++) {
      if (!o.isWorkday(str(day)) || (used.get(day) ?? 0) + it.load > o.capacityPerDay + 1e-9) continue;
      if (day <= it.d) placed = day; else late = day;
      break;
    }
    if (placed !== null) { used.set(placed, (used.get(placed) ?? 0) + it.load); out.set(it.id, { id: it.id, due: it.due, planned: str(placed), overflow: false }); }
    else if (late !== null) { used.set(late, (used.get(late) ?? 0) + it.load); out.set(it.id, { id: it.id, due: it.due, planned: null, overflow: true, plannedLate: str(late) }); }
    else out.set(it.id, { id: it.id, due: it.due, planned: null, overflow: true });
  }
  return items.map((it) => out.get(it.id)!);
}
