// 利用者側が決める API の契約（consumer-driven contract）を、型と形で照合する。Pact の matcher に近い書き方。
// - like(例): 値そのものではなく型が同じなら合格（数値なら数値、オブジェクトなら各項目を再帰的に）
// - eachLike(例, {min}): 配列の全要素が例と同じ形。min 件以上
// - regex / integer / decimal / iso8601 / uuid / oneOf / nullable / optional
// - 期待に無い項目が実際にあっても合格（追加は互換）。strict() の中だけは余分な項目も不合格
// - reify(契約) で例の値を組み立て、利用者側のテストのモック応答に使う（契約と応答例がずれない）

const M = Symbol('matcher');
export type Matcher = {
  [M]: true;
  kind: string;
  example: unknown;
  check: (v: unknown, path: string, out: Mismatch[], strict: boolean) => void;
};
export type Mismatch = { path: string; expected: string; actual: string };

const isMatcher = (v: unknown): v is Matcher => !!v && typeof v === 'object' && M in (v as object);
const typeName = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const show = (v: unknown) => {
  const s = JSON.stringify(v);
  return s === undefined ? String(v) : s.length > 60 ? s.slice(0, 57) + '...' : s;
};
const mk = (kind: string, example: unknown, check: Matcher['check']): Matcher => ({ [M]: true, kind, example, check });

/** 型だけを照合（オブジェクト・配列の中身も再帰的に like として扱う） */
export const like = (example: unknown): Matcher => mk('like', example, (v, path, out, strict) => matchShape(example, v, path, out, strict, true));

export const eachLike = (example: unknown, opts: { min?: number } = {}): Matcher =>
  mk('eachLike', [reify(example)], (v, path, out, strict) => {
    if (!Array.isArray(v)) return void out.push({ path, expected: 'array', actual: typeName(v) });
    const min = opts.min ?? 1;
    if (v.length < min) out.push({ path, expected: `${min} 件以上`, actual: `${v.length} 件` });
    v.forEach((x, i) => matchShape(example, x, `${path}[${i}]`, out, strict, true));
  });

export const regex = (re: RegExp, example: string): Matcher => {
  const full = new RegExp(`^(?:${re.source})$`, re.flags.replace('g', ''));
  if (!full.test(example)) throw new Error(`regex の例 ${show(example)} が ${re} に合わない`);
  return mk('regex', example, (v, path, out) => {
    if (typeof v !== 'string' || !full.test(v)) out.push({ path, expected: `文字列 /${re.source}/`, actual: show(v) });
  });
};
export const integer = (example = 1): Matcher =>
  mk('integer', example, (v, path, out) => {
    if (!Number.isInteger(v)) out.push({ path, expected: '整数', actual: show(v) });
  });
export const decimal = (example = 1.5): Matcher =>
  mk('decimal', example, (v, path, out) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) out.push({ path, expected: '数値', actual: show(v) });
  });
const ISO = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
export const iso8601 = (example = '2026-04-01T09:00:00Z'): Matcher =>
  mk('iso8601', example, (v, path, out) => {
    if (typeof v !== 'string' || !ISO.test(v) || !realDate(v)) out.push({ path, expected: 'ISO 8601 の日付・日時', actual: show(v) });
  });
/** 2026-02-30 のような存在しない日付を弾く */
const realDate = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
export const uuid = (example = '00000000-0000-4000-8000-000000000000') => regex(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/, example);
export const oneOf = (...values: unknown[]): Matcher =>
  mk('oneOf', values[0], (v, path, out) => {
    if (!values.some((x) => Object.is(x, v)))
      out.push({
        path,
        expected: `いずれか ${values.map(show).join(' | ')}`,
        actual: show(v),
      });
  });
/** null も許す */
export const nullable = (inner: unknown): Matcher =>
  mk('nullable', reify(inner), (v, path, out, strict) => {
    if (v !== null) matchShape(inner, v, path, out, strict, false);
  });
/** 項目が無くてもよい（あれば形を照合） */
export const optional = (inner: unknown): Matcher =>
  mk('optional', reify(inner), (v, path, out, strict) => {
    if (v !== undefined) matchShape(inner, v, path, out, strict, false);
  });
/** この中では期待に無い項目を不合格にする */
export const strict = (inner: unknown): Matcher => mk('strict', reify(inner), (v, path, out) => matchShape(inner, v, path, out, true, false));

function matchShape(expected: unknown, actual: unknown, path: string, out: Mismatch[], strictMode: boolean, loose: boolean) {
  if (isMatcher(expected)) return expected.check(actual, path, out, strictMode);
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual))
      return void out.push({
        path,
        expected: 'array',
        actual: typeName(actual),
      });
    // like の中の配列は件数を問わず、全要素が先頭の例と同じ形かを見る
    if (loose && expected.length) return void actual.forEach((x, i) => matchShape(expected[0], x, `${path}[${i}]`, out, strictMode, loose));
    if (actual.length !== expected.length)
      out.push({
        path,
        expected: `${expected.length} 件`,
        actual: `${actual.length} 件`,
      });
    expected.forEach((e, i) => matchShape(e, actual[i], `${path}[${i}]`, out, strictMode, loose));
    return;
  }
  if (expected && typeof expected === 'object') {
    if (!actual || typeof actual !== 'object' || Array.isArray(actual))
      return void out.push({
        path,
        expected: 'object',
        actual: typeName(actual),
      });
    for (const [k, e] of Object.entries(expected)) {
      const p = `${path}.${k}`;
      const has = Object.prototype.hasOwnProperty.call(actual, k);
      if (!has && !(isMatcher(e) && e.kind === 'optional')) {
        out.push({ path: p, expected: '項目あり', actual: '無し' });
        continue;
      }
      matchShape(e, (actual as Record<string, unknown>)[k], p, out, strictMode, loose);
    }
    if (strictMode)
      for (const k of Object.keys(actual))
        if (!(k in expected))
          out.push({
            path: `${path}.${k}`,
            expected: '項目無し（strict）',
            actual: show((actual as Record<string, unknown>)[k]),
          });
    return;
  }
  if (loose) {
    if (typeName(expected) !== typeName(actual))
      out.push({
        path,
        expected: typeName(expected),
        actual: `${typeName(actual)} ${show(actual)}`,
      });
    return;
  }
  if (!Object.is(expected, actual)) out.push({ path, expected: show(expected), actual: show(actual) });
}

/** 契約と実際の値を照合。空配列なら合格 */
export function matchContract(contract: unknown, actual: unknown): Mismatch[] {
  const out: Mismatch[] = [];
  matchShape(contract, actual, '$', out, false, false);
  return out;
}

export class ContractError extends Error {
  constructor(readonly mismatches: Mismatch[]) {
    super(`契約と合わない（${mismatches.length} 件）\n` + mismatches.map((m) => `  ${m.path}: 期待 ${m.expected} / 実際 ${m.actual}`).join('\n'));
  }
}

export function assertContract(contract: unknown, actual: unknown) {
  const m = matchContract(contract, actual);
  if (m.length) throw new ContractError(m);
}

/** 契約から例の値を組み立てる（モック応答・ドキュメントの例に使う） */
export function reify(contract: unknown): unknown {
  if (isMatcher(contract)) return contract.kind === 'like' ? reify(contract.example) : contract.example;
  if (Array.isArray(contract)) return contract.map(reify);
  if (contract && typeof contract === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(contract)) out[k] = reify(v);
    return out;
  }
  return contract;
}

/** HTTP のやり取りの契約（利用者側のテストで使った分を、提供側のテストで再生して照合する） */
export type Interaction = {
  description: string;
  request: {
    method: string;
    path: string;
    query?: Record<string, string>;
    headers?: Record<string, string>;
    body?: unknown;
  };
  response: {
    status: number;
    headers?: Record<string, string>;
    body?: unknown;
  };
};

/** 提供側の検証: 各やり取りを send で実際に送り、ステータス・ヘッダー・本文を照合する */
export async function verifyProvider(
  interactions: Interaction[],
  send: (req: Interaction['request'] & { body?: unknown }) => Promise<{
    status: number;
    headers: Record<string, string>;
    body: unknown;
  }>,
) {
  const results: {
    description: string;
    ok: boolean;
    mismatches: Mismatch[];
  }[] = [];
  for (const it of interactions) {
    const res = await send({ ...it.request, body: reify(it.request.body) });
    const mismatches: Mismatch[] = [];
    if (res.status !== it.response.status)
      mismatches.push({
        path: 'status',
        expected: String(it.response.status),
        actual: String(res.status),
      });
    const lower = Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), v]));
    for (const [k, v] of Object.entries(it.response.headers ?? {})) {
      const got = lower[k.toLowerCase()];
      if (got === undefined || !got.toLowerCase().startsWith(v.toLowerCase()))
        mismatches.push({
          path: `header.${k}`,
          expected: v,
          actual: got ?? '無し',
        });
    }
    if (it.response.body !== undefined) {
      const m: Mismatch[] = [];
      matchShape(it.response.body, res.body, '$', m, false, false);
      mismatches.push(...m);
    }
    results.push({
      description: it.description,
      ok: mismatches.length === 0,
      mismatches,
    });
  }
  return results;
}
