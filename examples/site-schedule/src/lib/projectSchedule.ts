/**
 * 工程表の計算（建築現場・プロジェクトの工程管理）。作業ごとの日数（稼働日）と先行作業から、稼働日カレンダー上の開始日・終了日、余裕日数（フロート）、
 * 遅れるとプロジェクト全体が遅れる作業（クリティカルパス）を求める純粋関数。休工日（雨天・安全点検・祝日）は isWorkday で渡す。
 * - schedule: 前進計算（最早の開始・終了）と後退計算（最遅の開始・終了）。余裕 = 最遅開始 − 最早開始（稼働日数）。余裕 0 がクリティカル
 * - 先行作業の関係は「終了後に開始」(FS)。lag は先行作業の終了の後に空ける稼働日数（養生期間など。負数で重ねる）。notBefore はこの日より前に着手しない
 * - days が 0 の作業はマイルストーン（日付は着手日と同じ）
 * - delayImpact: ある作業の日数が延びたとき、完了日・クリティカルがどう変わるか
 * 日付は 'YYYY-MM-DD'（日本時間の暦の日付）。循環・未定義の先行作業は例外。
 */
const DAY = 86_400_000;
const MAX_TASKS = 2000;
const MAX_SPAN_DAYS = 3650 * 2;
const toNum = (s: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
};
const toStr = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

export type Dep = { id: string; /** 先行作業の終了の後に空ける稼働日数（既定 0）。 */ lag?: number };
export type Task = { id: string; /** 稼働日数（0 でマイルストーン）。 */ days: number; needs?: readonly (string | Dep)[]; /** この日より前に着手しない。 */ notBefore?: string };
export type Scheduled = {
  id: string; start: string; end: string; days: number;
  /** 余裕（稼働日）。0 でクリティカル。期限（deadline）を過ぎる計画では負になる。 */
  float: number; critical: boolean;
};
export type Plan = { tasks: Scheduled[]; start: string; end: string; /** 期限があるときの超過（稼働日。負なら余裕）。 */ lateBy?: number; criticalPath: string[] };

/** 稼働日の並び。指定日以降の稼働日を必要なだけ遅延生成する。 */
export function calendar(from: string, isWorkday: (date: string) => boolean) {
  const first = toNum(from);
  const days: number[] = [];
  let cursor = first;
  const grow = (n: number) => {
    while (days.length <= n) {
      if (cursor - first > MAX_SPAN_DAYS) throw new RangeError('稼働日が見つかりません（休工日が多すぎます）');
      if (isWorkday(toStr(cursor))) days.push(cursor);
      cursor++;
    }
  };
  return {
    /** n 番目（0 始まり）の稼働日。 */
    at(n: number): string { grow(n); return toStr(days[n]!); },
    /** 日付以降で最初の稼働日の番号。 */
    indexOnOrAfter(date: string): number {
      const t = toNum(date);
      if (t < first) return 0;
      for (let i = 0; ; i++) { grow(i); if (days[i]! >= t) return i; }
    },
    /** 日付以前で最後の稼働日の番号（from より前なら -1）。 */
    indexOnOrBefore(date: string): number {
      const t = toNum(date);
      if (t < first) return -1;
      let i = 0;
      for (; ; i++) { grow(i); if (days[i]! > t) break; }
      return i - 1;
    },
  };
}

/** n 稼働日後（n=0 は当日が稼働日でなければ直後の稼働日）。 */
export function addWorkdays(date: string, n: number, isWorkday: (d: string) => boolean): string {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be a non-negative integer');
  const cal = calendar(date, isWorkday);
  return cal.at(n);
}

const dep = (d: string | Dep): Required<Dep> => (typeof d === 'string' ? { id: d, lag: 0 } : { id: d.id, lag: d.lag ?? 0 });

export function schedule(tasks: readonly Task[], opts: { start: string; isWorkday: (date: string) => boolean; /** 完了期限。あれば余裕はこの日に対して計算する。 */ deadline?: string }): Plan {
  if (tasks.length === 0) throw new RangeError('作業がありません');
  if (tasks.length > MAX_TASKS) throw new RangeError(`作業は ${MAX_TASKS} 個までです`);
  const byId = new Map<string, Task>();
  for (const t of tasks) {
    if (byId.has(t.id)) throw new RangeError(`作業 ID が重複しています: ${t.id}`);
    if (!Number.isInteger(t.days) || t.days < 0 || t.days > 3650) throw new RangeError(`${t.id}: days は 0 以上の整数です`);
    byId.set(t.id, t);
  }
  const needs = new Map<string, Required<Dep>[]>();
  for (const t of tasks) {
    const ds = (t.needs ?? []).map(dep);
    for (const d of ds) {
      if (!byId.has(d.id)) throw new RangeError(`${t.id}: 未定義の先行作業 ${d.id}`);
      if (d.id === t.id) throw new RangeError(`${t.id}: 自分自身を先行にできません`);
      if (!Number.isInteger(d.lag) || Math.abs(d.lag) > 3650) throw new RangeError(`${t.id}: lag が正しくありません`);
    }
    needs.set(t.id, ds);
  }
  // 位相順（循環があれば経路を示す）
  const order: string[] = [];
  const state = new Map<string, 1 | 2>();
  const visit = (id: string, path: string[]) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) throw new RangeError(`循環した依存があります: ${[...path.slice(path.indexOf(id)), id].join(' → ')}`);
    state.set(id, 1);
    for (const d of needs.get(id)!) visit(d.id, [...path, id]);
    state.set(id, 2); order.push(id);
  };
  for (const t of tasks) visit(t.id, []);

  const cal = calendar(opts.start, opts.isWorkday);
  const es = new Map<string, number>(); const ef = new Map<string, number>(); // ef は終了の次の稼働日の番号（排他的）
  for (const id of order) {
    const t = byId.get(id)!;
    let s = t.notBefore ? cal.indexOnOrAfter(t.notBefore) : 0;
    for (const d of needs.get(id)!) s = Math.max(s, ef.get(d.id)! + d.lag);
    s = Math.max(0, s);
    es.set(id, s); ef.set(id, s + t.days);
  }
  const projectEf = Math.max(...[...ef.values()]);
  // 期限があれば、その日以前の最後の稼働日の次を終点にする
  const limit = opts.deadline ? cal.indexOnOrBefore(opts.deadline) + 1 : projectEf;
  const succ = new Map<string, { id: string; lag: number }[]>();
  for (const t of tasks) for (const d of needs.get(t.id)!) (succ.get(d.id) ?? succ.set(d.id, []).get(d.id)!).push({ id: t.id, lag: d.lag });
  const lf = new Map<string, number>(); const ls = new Map<string, number>();
  for (const id of [...order].reverse()) {
    let f = limit;
    for (const s of succ.get(id) ?? []) f = Math.min(f, ls.get(s.id)! - s.lag);
    lf.set(id, f); ls.set(id, f - byId.get(id)!.days);
  }
  const out: Scheduled[] = tasks.map((t) => {
    const s = es.get(t.id)!; const e = ef.get(t.id)!;
    const float = ls.get(t.id)! - s;
    return { id: t.id, start: cal.at(s), end: t.days === 0 ? cal.at(s) : cal.at(e - 1), days: t.days, float, critical: false };
  });
  const minFloat = Math.min(...out.map((t) => t.float));
  for (const t of out) t.critical = t.float === minFloat;
  const criticalPath = order.filter((id) => out.find((t) => t.id === id)!.critical);
  const last = out.reduce((a, b) => (b.end > a.end ? b : a));
  return {
    tasks: out, start: out.reduce((a, b) => (b.start < a ? b.start : a), out[0]!.start), end: last.end,
    ...(opts.deadline ? { lateBy: projectEf - limit } : {}), criticalPath,
  };
}

/** ある作業の日数が extraDays 延びたときの影響（完了日の遅れ・新たにクリティカルになる作業）。 */
export function delayImpact(tasks: readonly Task[], opts: Parameters<typeof schedule>[1], taskId: string, extraDays: number) {
  if (!tasks.some((t) => t.id === taskId)) throw new RangeError(`未定義の作業: ${taskId}`);
  const before = schedule(tasks, opts);
  const after = schedule(tasks.map((t) => (t.id === taskId ? { ...t, days: Math.max(0, t.days + extraDays) } : t)), opts);
  const cal = calendar(opts.start, opts.isWorkday);
  const slipWorkdays = cal.indexOnOrBefore(after.end) - cal.indexOnOrBefore(before.end);
  const wasCritical = new Set(before.criticalPath);
  return { endBefore: before.end, endAfter: after.end, slipWorkdays, newlyCritical: after.criticalPath.filter((id) => !wasCritical.has(id)), moved: after.tasks.filter((t) => before.tasks.find((b) => b.id === t.id)!.end !== t.end).map((t) => t.id) };
}
