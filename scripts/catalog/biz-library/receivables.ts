/**
 * 債権管理: 年齢別の滞留（エイジング）と、消滅時効の完成日（民法 166・147〜153 条）。
 * - agingBucket / agingReport: 期限からの経過日数で「期限前・1〜30 日・31〜60 日・61〜90 日・91 日以上」に分けて集計する
 * - limitationStatus: 時効の完成日（期間の最後の日）を求める。起算日は期限の翌日（初日不算入）、5 年なら応当日の前日に満了（閏日の 2/29 期限は 2/28）
 *   - 承認（一部の弁済・承認書）: その日から新たに時効が進む（更新）
 *   - 催告（督促状など）: 6 か月は完成を猶予する。猶予中の再度の催告に効力はなく、1 回だけ
 *   - 裁判上の請求: 手続きの間は進まない。確定判決で、その日から 10 年に更新。判決なしで終わったら終了から 6 か月は猶予
 * 日付は 'YYYY-MM-DD'（日本時間の暦の日付）。時効は完成しても、債務者が援用して初めて消える（この関数は「完成しているか」を返す）。
 */
const DAY = 86_400_000;
function dayNum(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
}
const dateOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const addDays = (s: string, n: number) => dateOf(dayNum(s) + n);
/** 月末にそろえる（1/31 + 1 か月 = 2/28）。応当日が無い月は月末。 */
function addMonths(s: string, n: number): string {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export type Bucket = 'not_due' | 'd1_30' | 'd31_60' | 'd61_90' | 'd91_plus';
export const BUCKETS: readonly Bucket[] = ['not_due', 'd1_30', 'd31_60', 'd61_90', 'd91_plus'];
/** 期限からの経過日数（期限当日は 0 = 期限前扱い）。 */
export function overdueDays(dueOn: string, asOf: string): number {
  return Math.max(0, dayNum(asOf) - dayNum(dueOn));
}
export function agingBucket(dueOn: string, asOf: string): Bucket {
  const d = overdueDays(dueOn, asOf);
  return d === 0 ? 'not_due' : d <= 30 ? 'd1_30' : d <= 60 ? 'd31_60' : d <= 90 ? 'd61_90' : 'd91_plus';
}
/** 取引先ごと・全体の残高を、経過日数の区分で集計する。残高が 0 以下の債権は含めない。 */
export function agingReport<T extends { customerId: string; dueOn: string; balance: number }>(claims: readonly T[], asOf: string): { total: Record<Bucket, number>; byCustomer: Record<string, Record<Bucket, number>> } {
  const zero = (): Record<Bucket, number> => ({ not_due: 0, d1_30: 0, d31_60: 0, d61_90: 0, d91_plus: 0 });
  const total = zero();
  const byCustomer: Record<string, Record<Bucket, number>> = {};
  for (const c of claims) {
    if (!Number.isSafeInteger(c.balance)) throw new RangeError('balance must be an integer');
    if (c.balance <= 0) continue;
    const b = agingBucket(c.dueOn, asOf);
    total[b] += c.balance;
    (byCustomer[c.customerId] ??= zero())[b] += c.balance;
  }
  return { total, byCustomer };
}

export type LimitationEvent =
  | { kind: 'acknowledge'; on: string }
  | { kind: 'demand'; on: string }
  | { kind: 'suit'; on: string }
  | { kind: 'suit_ended'; on: string }
  | { kind: 'judgment'; on: string };
export type LimitationStatus = {
  /** 時効が完成する日（その日の終了で完成）。訴訟が続いている間は null */
  expiresOn: string | null;
  status: 'running' | 'suspended' | 'expired';
  /** 基準日から完成日までの日数（完成済みは 0 以下、訴訟中は null） */
  remainingDays: number | null;
  notes: string[];
};

/**
 * 時効の完成日と状態。years は 5（通常の債権。権利を行使できると知った時から）。
 * 出来事は日付順に処理する（同じ日は 承認 → 催告 → 訴訟 → 終了 → 判決 の順）。
 */
export function limitationStatus(c: { dueOn: string; years?: number }, events: readonly LimitationEvent[], asOf: string): LimitationStatus {
  const years = c.years ?? 5;
  if (!Number.isInteger(years) || years < 1 || years > 30) throw new RangeError('years must be an integer between 1 and 30');
  dayNum(c.dueOn); dayNum(asOf);
  const order = { acknowledge: 0, demand: 1, suit: 2, suit_ended: 3, judgment: 4 } as const;
  const sorted = [...events].sort((a, b) => dayNum(a.on) - dayNum(b.on) || order[a.kind] - order[b.kind]);
  const notes: string[] = [];
  /** 起算日の翌日（初日不算入）から数え、応当日の前日に満了 */
  const expiryM = (from: string, months: number) => addDays(addMonths(addDays(from, 1), months), -1);
  const expiry = (from: string, y: number) => expiryM(from, y * 12);
  let expiresOn: string | null = expiry(c.dueOn, years);
  let demandUsed = false;
  let suitOpen = false;
  for (const e of sorted) {
    if (dayNum(e.on) > dayNum(asOf)) break; // 基準日より先の出来事は見ない
    if (e.kind === 'acknowledge') {
      expiresOn = expiry(e.on, years); demandUsed = false; suitOpen = false;
      notes.push(`${e.on} 承認（一部の弁済など）で更新`);
    } else if (e.kind === 'demand') {
      if (suitOpen) { notes.push(`${e.on} 訴訟係属中の催告は記録のみ`); continue; }
      const alreadyExpired = expiresOn !== null && dayNum(e.on) > dayNum(expiresOn);
      if (alreadyExpired) { notes.push(`${e.on} 催告は完成後のため効力なし`); continue; }
      if (demandUsed) { notes.push(`${e.on} 催告は 2 回目のため猶予なし`); continue; }
      demandUsed = true;
      const until = expiryM(e.on, 6);
      if (expiresOn !== null && dayNum(until) > dayNum(expiresOn)) expiresOn = until;
      notes.push(`${e.on} 催告で 6 か月猶予`);
    } else if (e.kind === 'suit') {
      if (expiresOn !== null && dayNum(e.on) > dayNum(expiresOn)) { notes.push(`${e.on} 提訴は完成後`); continue; }
      suitOpen = true; expiresOn = null;
      notes.push(`${e.on} 裁判上の請求で進行停止`);
    } else if (e.kind === 'suit_ended') {
      if (!suitOpen) { notes.push(`${e.on} 係属中の訴訟がないため、終了の記録は無視`); continue; }
      suitOpen = false; expiresOn = expiryM(e.on, 6);
      notes.push(`${e.on} 判決なしで終了、6 か月猶予`);
    } else {
      if (!suitOpen) { notes.push(`${e.on} 係属中の訴訟がないため、判決の記録は無視`); continue; }
      suitOpen = false; demandUsed = false; expiresOn = expiry(e.on, 10);
      notes.push(`${e.on} 確定判決で 10 年に更新`);
    }
  }
  if (suitOpen || expiresOn === null) return { expiresOn: null, status: 'suspended', remainingDays: null, notes };
  const remainingDays = dayNum(expiresOn) - dayNum(asOf);
  return { expiresOn, status: remainingDays < 0 ? 'expired' : 'running', remainingDays, notes };
}
