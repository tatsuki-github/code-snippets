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
  boolean: (o: { coerce?: boolean } = {}) =>
    make<boolean>((i, p, is) => {
      if (typeof i === 'boolean') return i;
      if (o.coerce && (i === 'true' || i === '1')) return true;
      if (o.coerce && (i === 'false' || i === '0')) return false;
      return fail(is, p, 'true または false で指定してください');
    }),
  enum: <const T extends readonly string[]>(values: T) =>
    make<T[number]>((i, p, is) => (typeof i === 'string' && values.includes(i) ? (i as T[number]) : fail(is, p, `${values.join(' / ')} のいずれかを指定してください`))),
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
