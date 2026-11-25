// 性質ベースのテスト（property-based testing）の小さな実装。
// ランダムな入力で「常に成り立つはずの性質」を何百回も確かめ、破れたら入力を小さく縮めて（shrink）報告する。
// - 乱数は種（seed）つき。失敗時の seed を渡せば同じ入力を再現できる
// - 値は「縮めた候補」を遅延で持つ木として生成するので、map / filter / 組み合わせても縮められる

export type Rng = () => number; // [0, 1)

/** mulberry32: 速く、同じ seed なら同じ列 */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 値と、それより小さい候補（遅延） */
export type Tree<T> = { value: T; shrinks: () => Iterable<Tree<T>> };

export class Arbitrary<T> {
  constructor(readonly generate: (rng: Rng, size: number) => Tree<T>) {}
  map<U>(f: (v: T) => U): Arbitrary<U> {
    const mapTree = (t: Tree<T>): Tree<U> => ({
      value: f(t.value),
      shrinks: () => mapIter(t.shrinks(), mapTree),
    });
    return new Arbitrary((rng, size) => mapTree(this.generate(rng, size)));
  }
  filter(pred: (v: T) => boolean, maxTries = 100): Arbitrary<T> {
    const filterTree = (t: Tree<T>): Tree<T> => ({
      value: t.value,
      shrinks: () =>
        mapIter(
          filterIter(t.shrinks(), (c) => pred(c.value)),
          filterTree,
        ),
    });
    return new Arbitrary((rng, size) => {
      for (let i = 0; i < maxTries; i++) {
        const t = this.generate(rng, size);
        if (pred(t.value)) return filterTree(t);
      }
      throw new PropertyError(`filter の条件を満たす値が ${maxTries} 回で作れなかった（条件が厳しすぎる）`);
    });
  }
  /** 生成した値から次の生成器を選ぶ（縮めるのは後段の値だけ） */
  chain<U>(f: (v: T) => Arbitrary<U>): Arbitrary<U> {
    return new Arbitrary((rng, size) => f(this.generate(rng, size).value).generate(rng, size));
  }
}

export class PropertyError extends Error {}

function* mapIter<A, B>(it: Iterable<A>, f: (a: A) => B) {
  for (const a of it) yield f(a);
}
function* filterIter<A>(it: Iterable<A>, p: (a: A) => boolean) {
  for (const a of it) if (p(a)) yield a;
}

// ---- 整数: 0（または範囲内で 0 に近い値）へ向かって半分ずつ縮める ----
function intTree(v: number, target: number): Tree<number> {
  return {
    value: v,
    shrinks: function* () {
      if (v === target) return;
      yield intTree(target, target);
      let diff = Math.trunc((v - target) / 2);
      while (diff !== 0) {
        const c = v - diff;
        if (c !== v) yield intTree(c, target);
        diff = Math.trunc(diff / 2);
      }
      const step = v > target ? v - 1 : v + 1;
      if (step !== target) yield intTree(step, target);
    },
  };
}

export const int = (min = -1000, max = 1000) => {
  if (!(Number.isInteger(min) && Number.isInteger(max) && min <= max)) throw new PropertyError('int の範囲が不正');
  const target = min <= 0 && 0 <= max ? 0 : Math.abs(min) < Math.abs(max) ? min : max;
  return new Arbitrary((rng) => intTree(min + Math.floor(rng() * (max - min + 1)), target));
};
export const nat = (max = 1000) => int(0, max);
export const bool = () => int(0, 1).map((n) => n === 1);
export const constant = <T>(v: T) => new Arbitrary<T>(() => ({ value: v, shrinks: () => [] }));
export const oneOf = <T>(...values: T[]) => {
  if (!values.length) throw new PropertyError('oneOf に候補が無い');
  return int(0, values.length - 1).map((i) => values[i]!);
};
/** いずれかの生成器から（前にあるものへ縮める） */
export const union = <T>(...arbs: Arbitrary<T>[]) =>
  new Arbitrary<T>((rng, size) => {
    const i = Math.floor(rng() * arbs.length);
    const t = arbs[i]!.generate(rng, size);
    return i === 0
      ? t
      : {
          value: t.value,
          shrinks: function* () {
            yield arbs[0]!.generate(seededRng(0), 0);
            yield* t.shrinks();
          },
        };
  });

// ---- 配列: 要素を削る → 各要素を縮める ----
function arrayTree<T>(items: Tree<T>[], minLength: number): Tree<T[]> {
  return {
    value: items.map((t) => t.value),
    shrinks: function* () {
      // 半分・4 分の 1 … を丸ごと削る
      for (let k = items.length - minLength; k > 0; k = Math.floor(k / 2))
        for (let start = 0; start + k <= items.length; start += k) yield arrayTree([...items.slice(0, start), ...items.slice(start + k)], minLength);
      for (let i = 0; i < items.length; i++) for (const s of items[i]!.shrinks()) yield arrayTree([...items.slice(0, i), s, ...items.slice(i + 1)], minLength);
    },
  };
}

export const array = <T>(item: Arbitrary<T>, opts: { minLength?: number; maxLength?: number } = {}) => {
  const minLength = opts.minLength ?? 0;
  return new Arbitrary<T[]>((rng, size) => {
    const maxLength = Math.max(minLength, opts.maxLength ?? Math.max(minLength, size));
    const len = minLength + Math.floor(rng() * (maxLength - minLength + 1));
    return arrayTree(
      Array.from({ length: len }, () => item.generate(rng, size)),
      minLength,
    );
  });
};

const DEFAULT_CHARS = 'abcxyzABC019 _-.,/@あア漢😀\n\t"\'\\<>&';
export const string = (opts: { chars?: string; minLength?: number; maxLength?: number } = {}) => {
  const chars = [...(opts.chars ?? DEFAULT_CHARS)];
  return array(int(0, chars.length - 1), opts).map((ix) => ix.map((i) => chars[i]!).join(''));
};

/** 各要素の生成器を並べる（[int(), string()] → [number, string]） */
export const tuple = <A extends unknown[]>(...arbs: { [K in keyof A]: Arbitrary<A[K]> }) =>
  new Arbitrary<A>((rng, size) => {
    const trees = arbs.map((a) => a.generate(rng, size));
    const build = (ts: Tree<unknown>[]): Tree<A> => ({
      value: ts.map((t) => t.value) as A,
      shrinks: function* () {
        for (let i = 0; i < ts.length; i++) for (const s of ts[i]!.shrinks()) yield build([...ts.slice(0, i), s, ...ts.slice(i + 1)]);
      },
    });
    return build(trees);
  });

/** オブジェクト（{ id: nat(), name: string() }） */
export const record = <R extends Record<string, unknown>>(shape: {
  [K in keyof R]: Arbitrary<R[K]>;
}) => {
  const keys = Object.keys(shape) as (keyof R)[];
  return tuple(...keys.map((k) => shape[k])).map((vals) => Object.fromEntries(keys.map((k, i) => [k, vals[i]])) as R);
};

export type CheckResult<T> =
  | { ok: true; runs: number; seed: number }
  | {
      ok: false;
      runs: number;
      seed: number;
      original: T;
      counterexample: T;
      shrinkSteps: number;
      error: unknown;
    };

/**
 * 性質を確かめる。pred が false を返すか例外を投げたら失敗。
 * size は回を追うごとに 1 → maxSize へ大きくなる（小さい入力から試す）。
 */
export function check<T>(
  arb: Arbitrary<T>,
  pred: (v: T) => boolean | void,
  opts: {
    runs?: number;
    seed?: number;
    maxSize?: number;
    maxShrinks?: number;
  } = {},
): CheckResult<T> {
  const runs = opts.runs ?? 200;
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const maxSize = opts.maxSize ?? 30;
  const rng = seededRng(seed);
  const fails = (v: T): { failed: boolean; error: unknown } => {
    try {
      return { failed: pred(v) === false, error: null };
    } catch (e) {
      return { failed: true, error: e };
    }
  };
  for (let i = 0; i < runs; i++) {
    const size = Math.round(1 + ((maxSize - 1) * i) / Math.max(1, runs - 1));
    const tree = arb.generate(rng, size);
    const first = fails(tree.value);
    if (!first.failed) continue;
    // 縮める: 失敗する候補が見つかったらそこから続ける（貪欲）
    let cur = tree;
    let error = first.error;
    let steps = 0;
    const limit = opts.maxShrinks ?? 1000;
    outer: while (steps < limit) {
      for (const cand of cur.shrinks()) {
        const r = fails(cand.value);
        if (r.failed) {
          cur = cand;
          error = r.error;
          steps++;
          continue outer;
        }
      }
      break;
    }
    return {
      ok: false,
      runs: i + 1,
      seed,
      original: tree.value,
      counterexample: cur.value,
      shrinkSteps: steps,
      error,
    };
  }
  return { ok: true, runs, seed };
}

/** テストの中で使う: 失敗したら縮めた反例と seed を載せて投げる */
export function assertProperty<T>(arb: Arbitrary<T>, pred: (v: T) => boolean | void, opts: Parameters<typeof check>[2] = {}) {
  const r = check(arb, pred, opts);
  if (r.ok) return;
  const why = r.error instanceof Error ? `\n理由: ${r.error.message}` : '';
  throw new PropertyError(`性質が破れた（${r.runs} 回目, seed=${r.seed}, 縮めた回数 ${r.shrinkSteps}）\n反例: ${show(r.counterexample)}${why}`);
}

const show = (v: unknown) => {
  try {
    return JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? `${x}n` : x === undefined ? '__undefined__' : x));
  } catch {
    return String(v);
  }
};
