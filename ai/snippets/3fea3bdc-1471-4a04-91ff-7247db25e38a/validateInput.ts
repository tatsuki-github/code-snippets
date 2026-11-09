import { HttpError } from './httpApp';

/** 外部入力（JSON ボディ・クエリ）の検証と型付け。未定義のキーは捨てる（過剰なプロパティの混入 = マスアサインメント対策）。 */
export type Issue = { path: string; message: string };
export interface Schema<T> {
  _parse(input: unknown, path: string, issues: Issue[]): T | undefined;
  optional(): Schema<T | undefined>;
  default(value: T): Schema<T>;
}
export type Infer<S> = S extends Schema<infer T> ? T : never;

function make<T>(parse: (input: unknown, path: string, issues: Issue[]) => T | undefined): Schema<T> {
  const s: Schema<T> = {
    _parse: parse,
    optional: () => make<T | undefined>((i, p, is) => (i === undefined || i === null || i === '' ? undefined : parse(i, p, is))),
    default: (d) => make<T>((i, p, is) => (i === undefined || i === null || i === '' ? d : parse(i, p, is))),
  };
  return s;
}
const fail = (issues: Issue[], path: string, message: string): undefined => (issues.push({ path: path || '(root)', message }), undefined);

export const v = {
  string: (o: { min?: number; max?: number; pattern?: RegExp; trim?: boolean; email?: boolean } = {}) =>
    make<string>((i, p, is) => {
      if (typeof i !== 'string') return fail(is, p, '文字列で指定してください');
      const s = o.trim === false ? i : i.trim();
      if ([...s].length < (o.min ?? 1)) return fail(is, p, o.min && o.min > 1 ? `${o.min}文字以上で入力してください` : '必須です');
      if (o.max !== undefined && [...s].length > o.max) return fail(is, p, `${o.max}文字以内で入力してください`);
      if (o.pattern && !o.pattern.test(s)) return fail(is, p, '形式が正しくありません');
      if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return fail(is, p, 'メールアドレスの形式が正しくありません');
      return s;
    }),
  number: (o: { int?: boolean; min?: number; max?: number; coerce?: boolean } = {}) =>
    make<number>((i, p, is) => {
      const n = o.coerce && typeof i === 'string' && i.trim() !== '' ? Number(i) : i;
      if (typeof n !== 'number' || !Number.isFinite(n)) return fail(is, p, '数値で指定してください');
      if (o.int && !Number.isInteger(n)) return fail(is, p, '整数で指定してください');
      if (o.min !== undefined && n < o.min) return fail(is, p, `${o.min}以上で指定してください`);
      if (o.max !== undefined && n > o.max) return fail(is, p, `${o.max}以下で指定してください`);
      return n;
    }),
  /** 暦の日付 'YYYY-MM-DD'（実在する日だけ。2026-02-30 は不可）。min / max も同じ形式で、文字列の比較で範囲を検査する。 */
  date: (o: { min?: string; max?: string } = {}) =>
    make<string>((i, p, is) => {
      const m = typeof i === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(i) : null;
      const t = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
      if (!m || !t || t.getUTCFullYear() !== Number(m[1]) || t.getUTCMonth() !== Number(m[2]) - 1 || t.getUTCDate() !== Number(m[3])) return fail(is, p, '日付は YYYY-MM-DD 形式の実在する日で指定してください');
      const s = i as string;
      if (o.min !== undefined && s < o.min) return fail(is, p, `${o.min} 以降の日付を指定してください`);
      if (o.max !== undefined && s > o.max) return fail(is, p, `${o.max} 以前の日付を指定してください`);
      return s;
    }),
  /**
   * 時差つきの日時（'2026-11-09T10:00:00+09:00' / '...Z'）。UTC の ISO 文字列（toISOString の形）にそろえて返す。
   * Date.parse は 2026-02-30 を 3/2 に繰り越し、時差のない文字列をサーバーのタイムゾーンで解釈するため、暦・時刻・時差を自前で検査する。
   */
  dateTime: () =>
    make<string>((i, p, is) => {
      const m = typeof i === 'string' ? /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(\.\d{1,3})?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(i) : null;
      const t = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
      if (!m || !t || t.getUTCFullYear() !== Number(m[1]) || t.getUTCMonth() !== Number(m[2]) - 1 || t.getUTCDate() !== Number(m[3])) return fail(is, p, '日時は時差つきの ISO 8601 形式(例: 2026-11-09T10:00:00+09:00)で指定してください');
      return new Date(i as string).toISOString();
    }),
  boolean: (o: { coerce?: boolean } = {}) =>
    make<boolean>((i, p, is) => {
      if (typeof i === 'boolean') return i;
      if (o.coerce && (i === 'true' || i === '1')) return true;
      if (o.coerce && (i === 'false' || i === '0')) return false;
      return fail(is, p, 'true または false で指定してください');
    }),
  enum: <const T extends readonly string[]>(values: T) =>
    make<T[number]>((i, p, is) => (typeof i === 'string' && values.includes(i) ? (i as T[number]) : fail(is, p, `${values.join(' / ')} のいずれかを指定してください`))),
  /** 決まった数値のどれか（税率 8 / 10 など）。範囲指定では 9 が通ってしまう値に使う。 */
  oneOf: <const T extends readonly number[]>(values: T) =>
    make<T[number]>((i, p, is) => (typeof i === 'number' && values.includes(i) ? (i as T[number]) : fail(is, p, `${values.join(' / ')} のいずれかを指定してください`))),
  /** 中身を問わない値（取込データなど、形が可変なもの）。深さと件数の上限だけ検査する。中身は呼び出し側で検証すること（ここを通った値を信用しない）。 */
  unknown: (o: { maxDepth?: number; maxNodes?: number } = {}) =>
    make<unknown>((i, p, is) => {
      let nodes = 0;
      const walk = (x: unknown, d: number): boolean => {
        if (++nodes > (o.maxNodes ?? 200_000)) return false;
        if (d > (o.maxDepth ?? 20)) return false;
        if (Array.isArray(x)) return x.every((e) => walk(e, d + 1));
        if (typeof x === 'object' && x !== null) return Object.values(x).every((e) => walk(e, d + 1));
        return true;
      };
      return walk(i, 0) ? i : fail(is, p, '入れ子が深すぎる、または要素が多すぎます');
    }),
  /** キーが自由な辞書（値はすべて同じスキーマ）。キー数の上限つき。__proto__ などの危険なキーは拒否する。 */
  record: <T>(value: Schema<T>, o: { max?: number } = {}) =>
    make<Record<string, T>>((i, p, is) => {
      if (typeof i !== 'object' || i === null || Array.isArray(i)) return fail(is, p, 'オブジェクトで指定してください');
      const keys = Object.keys(i);
      if (keys.length > (o.max ?? 1000)) return fail(is, p, `${o.max ?? 1000}件以内にしてください`);
      if (keys.some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype')) return fail(is, p, '使えないキーが含まれています');
      const before = is.length;
      const out = Object.create(null) as Record<string, T>;
      for (const k of keys) out[k] = value._parse((i as Record<string, unknown>)[k], p ? `${p}.${k}` : k, is) as T;
      return is.length > before ? undefined : out;
    }),
  /**
   * 種類によって形が違うオブジェクト（設問の kind: 'single' | 'multiple'、支払方法の type など）。key の値でスキーマを選ぶ。
   * 各スキーマに key を書かなくても、結果には key の値が入る（型も種類ごとに絞り込める）。未知の種類は 422。
   */
  discriminated: <K extends string, M extends Record<string, Schema<object>>>(key: K, map: M) =>
    make<{ [T in keyof M & string]: Infer<M[T]> & { [P in K]: T } }[keyof M & string]>((i, p, is) => {
      if (typeof i !== 'object' || i === null || Array.isArray(i)) return fail(is, p, 'オブジェクトで指定してください');
      const tag = (i as Record<string, unknown>)[key];
      if (typeof tag !== 'string' || !Object.hasOwn(map, tag)) return fail(is, p ? `${p}.${key}` : key, `${Object.keys(map).join(' / ')} のいずれかを指定してください`);
      const out = map[tag]!._parse(i, p, is);
      return out === undefined ? undefined : ({ ...out, [key]: tag } as never);
    }),
  array: <T>(item: Schema<T>, o: { min?: number; max?: number } = {}) =>
    make<T[]>((i, p, is) => {
      if (!Array.isArray(i)) return fail(is, p, '配列で指定してください');
      if (i.length < (o.min ?? 0)) return fail(is, p, `${o.min}件以上必要です`);
      if (i.length > (o.max ?? 1000)) return fail(is, p, `${o.max ?? 1000}件以内にしてください`);
      const before = is.length;
      const out = i.map((x, idx) => item._parse(x, `${p}[${idx}]`, is) as T);
      return is.length > before ? undefined : out;
    }),
  object: <S extends Record<string, Schema<unknown>>>(shape: S) =>
    make<{ [K in keyof S]: Infer<S[K]> }>((i, p, is) => {
      if (typeof i !== 'object' || i === null || Array.isArray(i)) return fail(is, p, 'オブジェクトで指定してください');
      const out: Record<string, unknown> = {};
      const before = is.length;
      for (const [k, s] of Object.entries(shape)) {
        const val = s._parse(Object.hasOwn(i, k) ? (i as Record<string, unknown>)[k] : undefined, p ? `${p}.${k}` : k, is);
        if (val !== undefined) out[k] = val;
      }
      return is.length > before ? undefined : (out as { [K in keyof S]: Infer<S[K]> });
    }),
};

export type ParseResult<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };
export function parse<T>(schema: Schema<T>, input: unknown): ParseResult<T> {
  const issues: Issue[] = [];
  const value = schema._parse(input, '', issues);
  return issues.length === 0 ? { ok: true, value: value as T } : { ok: false, issues };
}
/** 検証に失敗したら 422（項目別のエラー付き）を投げる。 */
export function parseOrThrow<T>(schema: Schema<T>, input: unknown): T {
  const r = parse(schema, input);
  if (!r.ok) throw new HttpError(422, '入力内容を確認してください', 'validation_error', r.issues);
  return r.value;
}
/** URLSearchParams を { key: 最初の値 } に変換する（クエリ検証用）。 */
export const queryObject = (u: URL): Record<string, string> => Object.fromEntries([...u.searchParams].filter(([k], i, a) => a.findIndex(([x]) => x === k) === i));
