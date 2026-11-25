// ペアワイズ（オールペア）法のテストケース生成。
// 因子（ブラウザ・OS・会員区分…）の全組み合わせは数が爆発するが、多くの不具合は 2 因子の組み合わせで起きる。
// 「どの 2 因子の値の組も少なくとも 1 回は出る」最小に近いケースを貪欲法（AETG 方式）で作る。
// - 制約（Safari は macOS / iOS だけ、など）を関数で渡す。作れない組は infeasible として報告する
// - 乱数は種つき。同じ入力なら同じケースになる（テスト項目書と差分を取れる）
// - 必ず入れたいケース（seeds）を先に入れてから、足りない組だけを埋める

export type Params = Record<string, readonly unknown[]>;
export type Case<P extends Params> = { [K in keyof P]: P[K][number] };
/** 一部の因子だけが決まった状態でも呼ばれる。まだ決まっていない因子は undefined（判断できないときは true を返す） */
export type Constraint<P extends Params> = (c: Partial<Case<P>>) => boolean;

export class PairwiseError extends Error {}

const rngOf = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export type PairwiseResult<P extends Params> = {
  cases: Case<P>[];
  /** 制約のもとで作れなかった 2 因子の値の組 */
  infeasible: { a: [string, unknown]; b: [string, unknown] }[];
  totalPairs: number;
  /** 全組み合わせの数（比較用） */
  exhaustive: number;
};

export function pairwise<P extends Params>(
  params: P,
  opts: {
    constraint?: Constraint<P>;
    seed?: number;
    candidates?: number;
    seeds?: Partial<Case<P>>[];
  } = {},
): PairwiseResult<P> {
  const keys = Object.keys(params) as (keyof P & string)[];
  if (keys.length < 2) throw new PairwiseError('因子は 2 つ以上必要');
  for (const k of keys) if (!params[k]!.length) throw new PairwiseError(`因子 "${k}" に値が無い`);
  const ok = opts.constraint ?? (() => true);
  const rng = rngOf(opts.seed ?? 1);
  const nCand = opts.candidates ?? 30;
  const vals = keys.map((k) => params[k]!);
  const pk = (i: number, a: number, j: number, b: number) => (i < j ? `${i}:${a}|${j}:${b}` : `${j}:${b}|${i}:${a}`);
  const toObj = (idx: (number | undefined)[]) => {
    const o: Record<string, unknown> = {};
    idx.forEach((v, i) => {
      if (v !== undefined) o[keys[i]!] = vals[i]![v];
    });
    return o as Partial<Case<P>>;
  };

  const uncovered = new Set<string>();
  const infeasible: PairwiseResult<P>['infeasible'] = [];
  let totalPairs = 0;
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++)
      for (let a = 0; a < vals[i]!.length; a++)
        for (let b = 0; b < vals[j]!.length; b++) {
          totalPairs++;
          const idx: (number | undefined)[] = [];
          idx[i] = a;
          idx[j] = b;
          if (ok(toObj(idx))) uncovered.add(pk(i, a, j, b));
          else
            infeasible.push({
              a: [keys[i]!, vals[i]![a]],
              b: [keys[j]!, vals[j]![b]],
            });
        }

  const cases: Case<P>[] = [];
  const cover = (idx: number[]) => {
    for (let i = 0; i < idx.length; i++) for (let j = i + 1; j < idx.length; j++) uncovered.delete(pk(i, idx[i]!, j, idx[j]!));
  };
  const gain = (idx: (number | undefined)[], k: number, v: number) => {
    let g = 0;
    idx.forEach((x, i) => {
      if (x !== undefined && i !== k && uncovered.has(pk(i, x, k, v))) g++;
    });
    return g;
  };
  const shuffle = <T>(xs: T[]) => {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [xs[i], xs[j]] = [xs[j]!, xs[i]!];
    }
    return xs;
  };

  // 必ず入れるケース（未指定の因子は貪欲に埋める）
  const complete = (start: (number | undefined)[]): number[] | null => {
    const idx = [...start];
    if (!ok(toObj(idx))) return null;
    for (const k of shuffle(keys.map((_, i) => i).filter((i) => idx[i] === undefined))) {
      let best = -1,
        bestGain = -1;
      for (const v of shuffle(vals[k]!.map((_, x) => x))) {
        idx[k] = v;
        if (ok(toObj(idx))) {
          const g = gain(idx, k, v);
          if (g > bestGain) ((best = v), (bestGain = g));
        }
        idx[k] = undefined;
      }
      if (best < 0) return null;
      idx[k] = best;
    }
    return ok(toObj(idx)) ? (idx as number[]) : null;
  };
  for (const s of opts.seeds ?? []) {
    const start = keys.map((k) => {
      if (!(k in s)) return undefined;
      const x = vals[keys.indexOf(k)]!.findIndex((v) => Object.is(v, (s as Record<string, unknown>)[k]));
      if (x < 0) throw new PairwiseError(`seeds の ${k}=${String((s as Record<string, unknown>)[k])} は値の一覧に無い`);
      return x;
    });
    let done: number[] | null = null;
    for (let t = 0; t < nCand && !done; t++) done = complete(start);
    if (!done) throw new PairwiseError(`seeds のケースが制約を満たせない: ${JSON.stringify(s)}`);
    cases.push(toObj(done) as Case<P>);
    cover(done);
  }

  while (uncovered.size) {
    const first = uncovered.values().next().value as string;
    const [[i, a], [j, b]] = first.split('|').map((p) => p.split(':').map(Number)) as [[number, number], [number, number]];
    let best: number[] | null = null,
      bestScore = -1;
    for (let c = 0; c < nCand; c++) {
      const start: (number | undefined)[] = keys.map(() => undefined);
      start[i] = a;
      start[j] = b;
      const done = complete(start);
      if (!done) continue;
      let score = 0;
      for (let x = 0; x < done.length; x++) for (let y = x + 1; y < done.length; y++) if (uncovered.has(pk(x, done[x]!, y, done[y]!))) score++;
      if (score > bestScore) ((best = done), (bestScore = score));
    }
    if (!best) {
      // 2 因子だけなら許されても、残りの因子をどう選んでも制約を満たせない組
      uncovered.delete(first);
      infeasible.push({
        a: [keys[i]!, vals[i]![a]],
        b: [keys[j]!, vals[j]![b]],
      });
      continue;
    }
    cases.push(toObj(best) as Case<P>);
    cover(best);
  }
  return {
    cases,
    infeasible,
    totalPairs,
    exhaustive: vals.reduce((n, v) => n * v.length, 1),
  };
}

/** 既存のテストケースで、まだ出ていない 2 因子の値の組を返す（手で作った項目書の確認用） */
export function uncoveredPairs<P extends Params>(params: P, cases: Partial<Case<P>>[], constraint?: Constraint<P>) {
  const keys = Object.keys(params);
  const out: { a: [string, unknown]; b: [string, unknown] }[] = [];
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++)
      for (const va of params[keys[i]!]!)
        for (const vb of params[keys[j]!]!) {
          if (constraint && !constraint({ [keys[i]!]: va, [keys[j]!]: vb } as Partial<Case<P>>)) continue;
          if (!cases.some((c) => Object.is((c as Record<string, unknown>)[keys[i]!], va) && Object.is((c as Record<string, unknown>)[keys[j]!], vb)))
            out.push({ a: [keys[i]!, va], b: [keys[j]!, vb] });
        }
  return out;
}
