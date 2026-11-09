/** 環境変数を起動時に検証して型付きの設定オブジェクトにする。不足・不正はまとめて報告し、秘密値はエラーに含めない。 */
type Field<T> = { parse: (raw: string) => T; secret?: boolean } & ({ required: true } | { required?: false; default: T });
const make = <T>(parse: (raw: string) => T) => (o: { secret?: boolean } & ({ required: true } | { default: T }) = { required: true } as never): Field<T> => ({ parse, ...o }) as Field<T>;

export const env = {
  string: make<string>((s) => s),
  int: make<number>((s) => {
    if (!/^-?\d+$/.test(s.trim())) throw new Error('integer expected');
    const n = Number(s);
    if (!Number.isSafeInteger(n)) throw new Error('integer is too large');
    return n;
  }),
  /** 小数を含む数値（金額の単価・比率・しきい値など）。NaN・Infinity・空文字は拒否する。 */
  number: make<number>((s) => {
    if (!/^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s.trim())) throw new Error('number expected');
    const n = Number(s);
    if (!Number.isFinite(n)) throw new Error('number expected');
    return n;
  }),
  bool: make<boolean>((s) => {
    const v = s.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(v)) return true;
    if (['0', 'false', 'no', 'off'].includes(v)) return false;
    throw new Error('boolean expected');
  }),
  url: make<string>((s) => {
    new URL(s);
    return s.replace(/\/+$/, '');
  }),
  oneOf: <const T extends readonly string[]>(values: T) => make<T[number]>((s) => {
    if (!values.includes(s)) throw new Error(`one of ${values.join('|')} expected`);
    return s as T[number];
  }),
  list: make<string[]>((s) => s.split(',').map((x) => x.trim()).filter(Boolean)),
};

export class EnvError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid environment:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'EnvError';
  }
}

export function loadConfig<S extends Record<string, Field<unknown>>>(schema: S, source: Record<string, string | undefined> = process.env): { [K in keyof S]: S[K] extends Field<infer T> ? T : never } {
  const out: Record<string, unknown> = {};
  const problems: string[] = [];
  for (const [name, f] of Object.entries(schema)) {
    const raw = source[name];
    if (raw === undefined || raw === '') {
      if ('default' in f) out[name] = f.default;
      else problems.push(`${name} is required`);
      continue;
    }
    try {
      out[name] = f.parse(raw);
    } catch (e) {
      problems.push(`${name}: ${(e as Error).message}${f.secret ? '' : ` (got "${raw.slice(0, 40)}")`}`); // 秘密値は表示しない
    }
  }
  if (problems.length) throw new EnvError(problems);
  return out as never;
}
