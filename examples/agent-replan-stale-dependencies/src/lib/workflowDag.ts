/**
 * 依存関係のある処理（解析パイプライン・夜間バッチ・承認の段取り）の実行管理の中核。処理の定義（誰が誰を待つか）の検証と、実行状態から
 * 「いま動かせる処理」「失敗したときの再試行・下流の見送り」「全体の状態」を求める純粋関数。状態の保存と実際の実行は呼び出し側（DB・ワーカー）が行う。
 * 状態の入出力は素のデータなので、そのまま DB の行や JSON に保存でき、テストでは時刻を渡して再現できる。
 */
export type StepDef = { id: string; needs: readonly string[]; /** 失敗したときの再試行回数（既定 0）。 */ retries?: number };
export type StepState = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped';
export type StepRun = { state: StepState; /** これまでの実行回数。 */ attempts: number; /** この時刻（ミリ秒）より前には再実行しない（再試行の待ち）。 */ notBefore?: number };
export type Runs = Record<string, StepRun>;
export const MAX_STEPS = 500;

/** 定義の検証。誤りの一覧（空なら OK）: 重複・未定義の依存・自己依存・循環・多すぎる処理。循環は経路を示す。 */
export function validateDag(steps: readonly StepDef[]): string[] {
  const errs: string[] = [];
  if (steps.length === 0) return ['処理が 1 つもありません'];
  if (steps.length > MAX_STEPS) return [`処理は ${MAX_STEPS} 個までです`];
  const ids = new Set<string>();
  for (const s of steps) {
    if (!/^[A-Za-z][A-Za-z0-9_.-]{0,60}$/.test(s.id)) errs.push(`処理 ID が正しくありません: ${s.id.slice(0, 30)}`);
    if (ids.has(s.id)) errs.push(`処理 ID が重複しています: ${s.id}`);
    ids.add(s.id);
    if (s.retries !== undefined && !(Number.isInteger(s.retries) && s.retries >= 0 && s.retries <= 10)) errs.push(`${s.id}: retries は 0〜10 の整数です`);
  }
  for (const s of steps) {
    for (const n of s.needs) {
      if (n === s.id) errs.push(`${s.id}: 自分自身を待っています`);
      else if (!ids.has(n)) errs.push(`${s.id}: 未定義の処理を待っています(${n})`);
    }
    if (new Set(s.needs).size !== s.needs.length) errs.push(`${s.id}: 依存が重複しています`);
  }
  if (errs.length) return errs;
  // 循環の検出（深さ優先。見つけた経路を示す）
  const by = new Map(steps.map((s) => [s.id, s]));
  const color = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    color.set(id, 1);
    stack.push(id);
    for (const n of by.get(id)!.needs) {
      if (color.get(n) === 1) return [...stack.slice(stack.indexOf(n)), n];
      if (!color.has(n)) { const c = visit(n); if (c) return c; }
    }
    stack.pop();
    color.set(id, 2);
    return null;
  };
  for (const s of steps) if (!color.has(s.id)) { const c = visit(s.id); if (c) return [`循環しています: ${c.join(' → ')}`]; }
  return [];
}

/** 実行順（依存を満たす順）。定義が不正なら例外。同じ段階の処理は定義の順。 */
export function topoOrder(steps: readonly StepDef[]): string[] {
  const errs = validateDag(steps);
  if (errs.length) throw new RangeError(errs[0]);
  const done = new Set<string>(), out: string[] = [];
  while (out.length < steps.length) for (const s of steps) if (!done.has(s.id) && s.needs.every((n) => done.has(n))) (done.add(s.id), out.push(s.id));
  return out;
}
/** ある処理が失敗したときに巻き込まれる処理（直接・間接に待っているものすべて）。 */
export function downstream(steps: readonly StepDef[], id: string): string[] {
  const out = new Set<string>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of steps) if (!out.has(s.id) && s.needs.some((n) => n === id || out.has(n))) (out.add(s.id), (grew = true));
  }
  return [...out];
}
/** 全処理を pending にした初期状態。 */
export const initialRuns = (steps: readonly StepDef[]): Runs => Object.fromEntries(steps.map((s) => [s.id, { state: 'pending' as StepState, attempts: 0 }]));
const ownRun = (runs: Runs, id: string) => Object.hasOwn(runs, id) ? runs[id] : undefined;

/** いま動かしてよい処理: pending で、待っている処理がすべて成功し、再試行の待ち時間が過ぎているもの。 */
export function readySteps(steps: readonly StepDef[], runs: Runs, nowMs: number): string[] {
  return steps.filter((s) => { const r = ownRun(runs, s.id); return r?.state === 'pending' && (r.notBefore ?? 0) <= nowMs && s.needs.every((n) => ownRun(runs, n)?.state === 'succeeded'); }).map((s) => s.id);
}
/** 処理を開始した（running にして回数を数える）。動かせない状態の処理は例外。 */
export function markStarted(steps: readonly StepDef[], runs: Runs, id: string, nowMs: number): Runs {
  if (!readySteps(steps, runs, nowMs).includes(id)) throw new RangeError(`step ${id} is not ready`);
  return { ...runs, [id]: { state: 'running', attempts: runs[id]!.attempts + 1 } };
}
/**
 * 処理が終わった。成功なら succeeded。失敗で再試行の残りがあれば、待ち時間（backoff）をおいて pending に戻す。
 * 残りがなければ（または retryable: false なら）failed にし、下流の処理をすべて skipped にする（動かさない）。
 * ワーカーへ渡した試行番号を expectedAttempt に指定すると、再試行中に届いた古い完了通知を拒否できる。
 */
export function onFinished(steps: readonly StepDef[], runs: Runs, id: string, outcome: 'succeeded' | 'failed', o: {
  nowMs: number; backoffMs?: (attempt: number) => number; retryable?: boolean; expectedAttempt?: number;
}): { runs: Runs; retried: boolean } {
  const cur = ownRun(runs, id);
  if (!cur || cur.state !== 'running') throw new RangeError(`step ${id} is not running`);
  if (o.expectedAttempt !== undefined && cur.attempts !== o.expectedAttempt) throw new RangeError(`stale attempt for step ${id}`);
  const def = steps.find((s) => s.id === id);
  if (!def || (outcome !== 'succeeded' && outcome !== 'failed')) throw new RangeError('unknown workflow step or outcome');
  if (outcome === 'succeeded') return { runs: { ...runs, [id]: { state: 'succeeded', attempts: cur.attempts } }, retried: false };
  if (o.retryable !== false && cur.attempts <= (def.retries ?? 0)) {
    const wait = (o.backoffMs ?? ((a) => Math.min(60_000 * 2 ** (a - 1), 3_600_000)))(cur.attempts);
    if (!Number.isFinite(wait) || wait < 0 || !Number.isFinite(o.nowMs + wait)) throw new RangeError('invalid workflow retry delay');
    return { runs: { ...runs, [id]: { state: 'pending', attempts: cur.attempts, notBefore: o.nowMs + wait } }, retried: true };
  }
  const next: Runs = { ...runs, [id]: { state: 'failed', attempts: cur.attempts } };
  for (const d of downstream(steps, id)) {
    const run = ownRun(next, d);
    if (run?.state === 'pending') next[d] = { ...run, state: 'skipped' };
  }
  return { runs: next, retried: false };
}
/**
 * 全体の状態: すべて成功なら succeeded、すべて未着手なら pending。動いている・まだ動かせる処理が残っていれば running
 * （一部が失敗していても、独立した枝が残っている間は running のまま）。残りがすべて終わった（成功・失敗・見送り）あとに失敗があれば failed。
 */
export function runStatus(steps: readonly StepDef[], runs: Runs): 'pending' | 'running' | 'succeeded' | 'failed' {
  const states = steps.map((s) => ownRun(runs, s.id)?.state ?? 'pending');
  if (states.every((s) => s === 'succeeded')) return 'succeeded';
  if (states.every((s) => s === 'pending')) return 'pending';
  if (states.some((s) => s === 'running' || s === 'pending')) return 'running';
  return 'failed';
}
