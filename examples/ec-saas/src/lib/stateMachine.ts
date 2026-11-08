/**
 * 状態遷移（申請→承認、受注→出荷→請求 など）の定義と検証。遷移表をデータとして持ち、許可されない遷移・終端状態からの遷移・ガード条件の不成立を
 * 理由つきで拒否する。定義自体の検査（到達できない状態・重複・未定義の状態）と Mermaid 図の出力つき。保存先に依存しない純粋なロジック。
 */
export type Guard<C> = (ctx: C) => true | string; // true で許可、文字列なら拒否の理由
export type Transition<S extends string, E extends string, C> = { from: S | readonly S[]; event: E; to: S; guard?: Guard<C> };
export type MachineDef<S extends string, E extends string, C> = { initial: S; final?: readonly S[]; transitions: readonly Transition<S, E, C>[] };

export class TransitionError extends Error {
  constructor(public readonly code: 'unknown_event' | 'not_allowed' | 'guard_failed' | 'final_state', public readonly from: string, public readonly event: string, message: string) {
    super(message);
    this.name = 'TransitionError';
  }
}
export type CanResult<S> = { ok: true; to: S } | { ok: false; code: TransitionError['code']; reason: string };

export function defineMachine<S extends string, E extends string, C = undefined>(def: MachineDef<S, E, C>) {
  const final = new Set<string>(def.final ?? []);
  const rows = def.transitions.flatMap((t) => (Array.isArray(t.from) ? (t.from as readonly S[]) : [t.from as S]).map((from) => ({ from, event: t.event, to: t.to, guard: t.guard })));
  const events = new Set<string>(rows.map((r) => r.event));
  const find = (from: S, event: E) => rows.find((r) => r.from === from && r.event === event);

  /** 実行せずに可否だけを調べる（画面のボタンの出し分けなど）。 */
  function can(state: S, event: E, ctx?: C): CanResult<S> {
    if (!events.has(event)) return { ok: false, code: 'unknown_event', reason: `未定義の操作です: ${String(event).slice(0, 40)}` };
    if (final.has(state)) return { ok: false, code: 'final_state', reason: `${state} は終了した状態のため操作できません` };
    const r = find(state, event);
    if (!r) return { ok: false, code: 'not_allowed', reason: `${state} では ${event} できません` };
    const g = r.guard?.(ctx as C);
    if (g !== undefined && g !== true) return { ok: false, code: 'guard_failed', reason: g };
    return { ok: true, to: r.to };
  }
  /** 次の状態を返す。許可されなければ TransitionError。保存するときは「現在の状態が from のときだけ更新」(UPDATE ... WHERE status = ?) にして競合を防ぐこと。 */
  function next(state: S, event: E, ctx?: C): S {
    const r = can(state, event, ctx);
    if (!r.ok) throw new TransitionError(r.code, state, event, r.reason);
    return r.to;
  }
  /** いまの状態で実行できる操作（ガードも評価する）。 */
  const allowedEvents = (state: S, ctx?: C): E[] => [...new Set(rows.filter((r) => r.from === state).map((r) => r.event))].filter((e) => can(state, e, ctx).ok);

  /** 定義の誤りを検出する（起動時またはテストで呼ぶ）。空なら問題なし。 */
  function validate(): string[] {
    const errs: string[] = [];
    const states = new Set<string>([def.initial, ...rows.flatMap((r) => [r.from, r.to]), ...final]);
    const seen = new Set<string>();
    for (const r of rows) {
      const k = `${r.from}|${r.event}`;
      if (seen.has(k)) errs.push(`重複した遷移です: ${r.from} --${r.event}-->`);
      seen.add(k);
      if (final.has(r.from)) errs.push(`終了状態 ${r.from} から遷移が定義されています(${r.event})`);
    }
    const reach = new Set<string>([def.initial]);
    for (let changed = true; changed; ) {
      changed = false;
      for (const r of rows) if (reach.has(r.from) && !reach.has(r.to)) (reach.add(r.to), (changed = true));
    }
    for (const s of states) if (!reach.has(s)) errs.push(`初期状態から到達できない状態です: ${s}`);
    for (const s of reach) if (!final.has(s) && !rows.some((r) => r.from === s)) errs.push(`行き止まりの状態です(終了状態に指定していない): ${s}`);
    return errs;
  }
  /** 仕様書・レビュー用の状態遷移図（Mermaid）。 */
  const toMermaid = (): string => ['stateDiagram-v2', `  [*] --> ${def.initial}`, ...rows.map((r) => `  ${r.from} --> ${r.to}: ${r.event}`), ...[...final].map((s) => `  ${s} --> [*]`)].join('\n');
  return { initial: def.initial, isFinal: (s: S) => final.has(s), can, next, allowedEvents, validate, toMermaid };
}
export type Machine<S extends string, E extends string, C = undefined> = ReturnType<typeof defineMachine<S, E, C>>;
