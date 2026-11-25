// テストデータのファクトリー。既定値・連番・トレイト（よく使う状態のまとまり）・上書き・関連データをまとめて定義する。
// - 毎回すべての項目を書かずに、テストで意味のある項目だけを上書きできる
// - 連番は factory ごと。resetSequences() でテストごとに戻せるので、ID が実行順に左右されない
// - 上書きは深くマージする（配列・Date・クラスのインスタンスは丸ごと置き換え）

export type DeepPartial<T> = T extends readonly unknown[] ? T : T extends Date ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

type Ctx = { seq: number };
type Defaults<T> = { [K in keyof T]: T[K] | ((ctx: Ctx) => T[K]) };

export class FactoryError extends Error {}

const registry = new Set<Factory<any, any>>();

export class Factory<T extends object, Traits extends string = never> {
  #seq = 0;
  constructor(
    readonly name: string,
    private readonly defaults: Defaults<T>,
    private readonly traits: Record<Traits, DeepPartial<T> | ((ctx: Ctx) => DeepPartial<T>)> = {} as never,
    private readonly afterBuild: ((obj: T, ctx: Ctx) => void)[] = [],
  ) {
    registry.add(this);
  }

  /** トレイトを足した新しいファクトリー（連番は元と別） */
  withTraits<N extends string>(traits: Record<N, DeepPartial<T> | ((ctx: Ctx) => DeepPartial<T>)>): Factory<T, Traits | N> {
    return new Factory<T, Traits | N>(this.name, this.defaults, { ...this.traits, ...traits } as never, this.afterBuild);
  }
  /** 組み立てた後の調整（関連する項目をそろえる・整合性の確認） */
  onBuild(fn: (obj: T, ctx: Ctx) => void): Factory<T, Traits> {
    return new Factory<T, Traits>(this.name, this.defaults, this.traits, [...this.afterBuild, fn]);
  }

  build(overrides: DeepPartial<T> = {} as DeepPartial<T>, ...traitNames: Traits[]): T {
    const ctx = { seq: ++this.#seq };
    const base = {} as Record<string, unknown>;
    for (const [k, v] of Object.entries(this.defaults)) base[k] = typeof v === 'function' ? (v as (c: Ctx) => unknown)(ctx) : clone(v);
    let obj = base as T;
    for (const t of traitNames) {
      if (!(t in this.traits)) throw new FactoryError(`${this.name}: トレイト "${t}" は定義されていない（${Object.keys(this.traits).join(', ') || 'なし'}）`);
      const patch = this.traits[t];
      obj = merge(obj, typeof patch === 'function' ? patch(ctx) : patch);
    }
    obj = merge(obj, overrides);
    for (const [k] of Object.entries(overrides as object)) if (!(k in base)) throw new FactoryError(`${this.name}: 未定義の項目 "${k}" を上書きしようとした（綴りの誤りの可能性）`);
    for (const fn of this.afterBuild) fn(obj, ctx);
    return obj;
  }

  buildList(n: number, overrides?: DeepPartial<T> | ((i: number) => DeepPartial<T>), ...traitNames: Traits[]): T[] {
    if (!(Number.isInteger(n) && n >= 0)) throw new FactoryError('buildList の件数は 0 以上の整数');
    return Array.from({ length: n }, (_, i) => this.build((typeof overrides === 'function' ? overrides(i) : overrides) ?? ({} as DeepPartial<T>), ...traitNames));
  }

  /** 保存まで行う（create: 保存処理を渡す。DB に入れて採番された値を返す場合など） */
  async create<R = T>(save: (obj: T) => Promise<R> | R, overrides?: DeepPartial<T>, ...traitNames: Traits[]): Promise<R> {
    return save(this.build(overrides, ...traitNames));
  }

  resetSequence() {
    this.#seq = 0;
  }
}

export function defineFactory<T extends object>(name: string, defaults: Defaults<T>) {
  return new Factory<T>(name, defaults);
}

/** すべてのファクトリーの連番を 1 に戻す（beforeEach で呼ぶ） */
export function resetSequences() {
  for (const f of registry) f.resetSequence();
}

/** 関連データ: 呼ばれたときに別のファクトリーで作る（既定値に使う） */
export const association =
  <A extends object>(f: Factory<A, any>, overrides?: DeepPartial<A>) =>
  () =>
    f.build(overrides);

/** 連番から作る値の便利関数 */
export const seq = {
  email:
    (prefix = 'user', domain = 'example.com') =>
    (c: Ctx) =>
      `${prefix}${c.seq}@${domain}`,
  id:
    (prefix = '') =>
    (c: Ctx) =>
      `${prefix}${String(c.seq).padStart(4, '0')}`,
  /** 起点から seq ごとに step ミリ秒ずつ進んだ日時 */
  date:
    (start: string | Date, stepMs = 86_400_000) =>
    (c: Ctx) =>
      new Date(new Date(start).getTime() + (c.seq - 1) * stepMs),
  pick:
    <V>(values: readonly V[]) =>
    (c: Ctx) =>
      values[(c.seq - 1) % values.length]!,
};

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

function clone<V>(v: V): V {
  if (Array.isArray(v)) return v.map(clone) as V;
  if (v instanceof Date) return new Date(v.getTime()) as V;
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as V;
  return v;
}

function merge<V>(base: V, patch: unknown): V {
  if (!isPlain(patch) || !isPlain(base)) return (patch === undefined ? base : clone(patch)) as V;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] = isPlain(v) && isPlain(out[k]) ? merge(out[k], v) : clone(v);
  }
  return out as V;
}
