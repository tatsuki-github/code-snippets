/**
 * 年次有給休暇の付与日数と取得義務（労働基準法第 39 条）。入社日から付与日・付与日数・失効日を出し、
 * 年 10 日以上付与される人の「年 5 日の取得義務」の期限と残りを計算する。日付は 'YYYY-MM-DD'。外部ライブラリ不要。
 * 法令の数値は 2026 年時点の定め。改正があれば TABLE を見直す。
 */
// 継続勤務 6 か月・1.5・2.5・…・6.5 年以上 の順（通常の労働者）
const FULL = [10, 11, 12, 14, 16, 18, 20];
// 週の所定労働日数ごとの比例付与（週 30 時間未満かつ週 4 日以下）
const PROPORTIONAL: Record<number, number[]> = {
  4: [7, 8, 9, 10, 12, 13, 15],
  3: [5, 6, 6, 8, 9, 10, 11],
  2: [3, 4, 4, 5, 6, 6, 7],
  1: [1, 2, 2, 2, 3, 3, 3],
};
export type Grant = { date: string; days: number; expiresOn: string; step: number };
export type Worker = { hireDate: string; weeklyDays: number; weeklyHours: number };

const pad = (n: number) => String(n).padStart(2, '0');
function parse(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new RangeError(`日付は YYYY-MM-DD で指定してください: ${s}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) throw new RangeError(`存在しない日付です: ${s}`);
  return { y, mo, d };
}
/** 月の加算（応当日が無い月は月末） */
export function addMonths(date: string, n: number): string {
  const { y, mo, d } = parse(date);
  const t = y * 12 + (mo - 1) + n;
  const ny = Math.floor(t / 12), nm = (t % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, new Date(Date.UTC(ny, nm, 0)).getUTCDate()))}`;
}

/** 付与日数。step 0 = 6 か月、1 = 1.5 年、…、6 = 6.5 年以上 */
export function grantDays(step: number, w: Pick<Worker, 'weeklyDays' | 'weeklyHours'>): number {
  const s = Math.min(Math.max(Math.trunc(step), 0), 6);
  if (!(w.weeklyDays >= 1) || !(w.weeklyHours > 0)) throw new RangeError('週の所定労働日数・時間を指定してください');
  const proportional = w.weeklyHours < 30 && w.weeklyDays <= 4;
  return (proportional ? PROPORTIONAL[Math.floor(w.weeklyDays)]! : FULL)[s]!;
}

/** asOf までに付与された（および asOf 時点の次回の）付与の一覧。失効は付与日から 2 年後 */
export function grantSchedule(w: Worker, asOf: string, opts: { attendedEnough?: (grantDate: string) => boolean } = {}): { grants: Grant[]; next: { date: string; days: number } | null } {
  parse(asOf);
  const grants: Grant[] = [];
  for (let step = 0; step < 60; step++) {
    const date = addMonths(w.hireDate, 6 + 12 * step);
    const days = grantDays(step, w);
    if (date > asOf) return { grants, next: { date, days } };
    // 付与の前年（初回は 6 か月）の出勤率が 8 割未満なら、その回は付与しない
    if (opts.attendedEnough && !opts.attendedEnough(date)) continue;
    grants.push({ date, days, expiresOn: addMonths(date, 24), step });
  }
  return { grants, next: null };
}

/** 年 5 日の取得義務。年 10 日以上付与された人が対象で、付与日から 1 年以内に 5 日取得させる */
export function fiveDayDuty(grant: Grant, takenDays: number, today: string) {
  const applies = grant.days >= 10;
  const deadline = addMonths(grant.date, 12);
  const remaining = applies ? Math.max(0, 5 - takenDays) : 0;
  // 期限の 90 日前までに 5 日に満たなければ「時季指定が必要」の目安
  const warnFrom = new Date(Date.parse(`${deadline}T00:00:00Z`) - 90 * 86_400_000).toISOString().slice(0, 10);
  return { applies, deadline, remaining, needsDesignation: applies && remaining > 0 && today >= warnFrom, overdue: applies && remaining > 0 && today > deadline };
}

/**
 * asOf 時点の有給の残日数（繰り越しを含む）。取得日ごとに、その日に有効な付与のうち古いもの（先に失効するもの）から消化する。
 * 取得した日数が有効な付与を超えるときは、超えた分は無視する（呼び出し側で残日数の確認をしてから取得を受け付ける）。
 */
export function balance(grants: Grant[], taken: { date: string; days: number }[], asOf: string): number {
  const rest = new Map(grants.map((g) => [g.date, g.days]));
  const byDate = [...grants].sort((a, b) => a.date.localeCompare(b.date));
  for (const t of [...taken].filter((x) => x.date <= asOf).sort((a, b) => a.date.localeCompare(b.date))) {
    let need = t.days;
    for (const g of byDate) {
      if (need <= 0) break;
      if (g.date > t.date || g.expiresOn <= t.date) continue;
      const use = Math.min(need, rest.get(g.date)!);
      rest.set(g.date, rest.get(g.date)! - use);
      need -= use;
    }
  }
  return byDate.filter((g) => g.date <= asOf && g.expiresOn > asOf).reduce((sum, g) => sum + rest.get(g.date)!, 0);
}
