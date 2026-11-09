/**
 * レンタル料金（建材・機材・車両・イベント備品）。貸出日から返却日までの課金日数と、日額・週額・月額のうち最も安くなる組み合わせ。
 * - billableDays: 貸出日・返却日を含めて数え、休日（日曜・祝日・年末年始など）を課金日数から除く。除く日は isExcluded で呼び出し側が決める
 * - rentalFee: 課金日数を、ブロック（週額 = 6 日分、月額 = 26 日分など）と日額で最も安く覆う（半端な日数はブロック 1 つの料金のほうが安ければそれにする）。最低課金日数つき
 * - rentalCharge: 予定の返却日を過ぎた分は延滞日数として、日額 × 倍率（既定 1.5 倍）で別に課金する
 * 金額は円の整数、日付は 'YYYY-MM-DD'（日本時間の暦の日付）。税・保証金・送料は含めない。
 */
export type Block = { days: number; rate: number; label?: string };
export type Terms = { dailyRate: number; blocks?: readonly Block[]; /** 最低課金日数（既定 1） */ minDays?: number; /** 延滞日数にかける日額の倍率（既定 1.5） */ overdueMultiplier?: number };
export type Line = { kind: 'block' | 'day'; label: string; count: number; amount: number };

const DAY = 86_400_000;
function dayNum(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
}
const dateOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

/** 貸出日から返却日まで（両端を含む）の課金日数。isExcluded が true の日は数えない。返却日が貸出日より前なら例外。 */
export function billableDays(outOn: string, returnOn: string, isExcluded: (date: string) => boolean = () => false): { span: number; billable: number } {
  const a = dayNum(outOn); const b = dayNum(returnOn);
  if (b < a) throw new RangeError('returnOn must not be before outOn');
  let billable = 0;
  for (let n = a; n <= b; n++) if (!isExcluded(dateOf(n))) billable++;
  return { span: b - a + 1, billable };
}

function checkTerms(t: Terms): void {
  if (!Number.isSafeInteger(t.dailyRate) || t.dailyRate < 0) throw new RangeError('dailyRate must be a non-negative integer');
  for (const b of t.blocks ?? []) if (!Number.isSafeInteger(b.days) || b.days < 2 || !Number.isSafeInteger(b.rate) || b.rate < 0) throw new RangeError('block days must be an integer >= 2 and rate a non-negative integer');
  if (t.minDays !== undefined && (!Number.isInteger(t.minDays) || t.minDays < 1)) throw new RangeError('minDays must be a positive integer');
  if (t.overdueMultiplier !== undefined && !(t.overdueMultiplier >= 1 && t.overdueMultiplier <= 10)) throw new RangeError('overdueMultiplier must be between 1 and 10');
}

/** 課金日数 days を最も安く覆う料金。ブロックは「その日数分の料金」で、半端な日数に使ってもよい（週額が日額 5 日分より安ければ 5 日でも週額）。 */
export function rentalFee(days: number, t: Terms): { fee: number; lines: Line[] } {
  checkTerms(t);
  if (!Number.isSafeInteger(days) || days < 0) throw new RangeError('days must be a non-negative integer');
  const billed = days === 0 ? 0 : Math.max(days, t.minDays ?? 1);
  const blocks = t.blocks ?? [];
  const cost: number[] = [0]; const how: ({ b: number } | 'day')[] = [];
  for (let d = 1; d <= billed; d++) {
    let best = cost[d - 1]! + t.dailyRate; let pick: { b: number } | 'day' = 'day';
    blocks.forEach((b, i) => { const c = cost[Math.max(0, d - b.days)]! + b.rate; if (c < best) { best = c; pick = { b: i }; } });
    cost[d] = best; how[d] = pick;
  }
  const counts = new Map<string, Line>();
  for (let d = billed; d > 0;) {
    const h = how[d]!;
    if (h === 'day') { const l = counts.get('day') ?? { kind: 'day' as const, label: '日額', count: 0, amount: 0 }; l.count++; l.amount += t.dailyRate; counts.set('day', l); d--; }
    else { const b = blocks[h.b]!; const key = `b${h.b}`; const l = counts.get(key) ?? { kind: 'block' as const, label: b.label ?? `${b.days}日`, count: 0, amount: 0 }; l.count++; l.amount += b.rate; counts.set(key, l); d = Math.max(0, d - b.days); }
  }
  return { fee: cost[billed] ?? 0, lines: [...counts.values()].sort((x, y) => (x.kind === y.kind ? y.amount - x.amount : x.kind === 'block' ? -1 : 1)) };
}

/** 貸出から返却までの料金。plannedReturnOn を過ぎて返却したら、過ぎた日数（課金日だけ）を日額 × 倍率で延滞料にする。 */
export function rentalCharge(o: { outOn: string; returnOn: string; plannedReturnOn?: string }, t: Terms, isExcluded: (date: string) => boolean = () => false): { rental: number; overdue: number; total: number; billableDays: number; overdueDays: number; lines: Line[] } {
  const planned = o.plannedReturnOn && dayNum(o.plannedReturnOn) < dayNum(o.returnOn) ? o.plannedReturnOn : o.returnOn;
  if (dayNum(planned) < dayNum(o.outOn)) throw new RangeError('plannedReturnOn must not be before outOn');
  const base = billableDays(o.outOn, planned, isExcluded).billable;
  const overdueDays = planned === o.returnOn ? 0 : billableDays(dateOf(dayNum(planned) + 1), o.returnOn, isExcluded).billable;
  const { fee, lines } = rentalFee(base, t);
  const overdue = Math.floor(overdueDays * t.dailyRate * (t.overdueMultiplier ?? 1.5) + 1e-9);
  return { rental: fee, overdue, total: fee + overdue, billableDays: base, overdueDays, lines };
}
