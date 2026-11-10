import { createHash } from 'node:crypto';

/**
 * 正規化 JSON（RFC 8785 JCS 準拠のサブセット）とハッシュ。
 * 「同じ内容なら必ず同じバイト列」にするので、凍結（スナップショット）・再実行の一致確認・署名・ハッシュチェーンの土台になる。
 * - キーは UTF-16 コード単位の昇順（localeCompare は環境で変わるので使わない）、空白なし
 * - undefined / NaN / Infinity / BigInt / 関数 / Date / Map / Set / 循環参照は例外（黙って落とすと、ハッシュが環境で変わる）
 * - -0 は 0、数値は JS の最短表現（JCS と同じ）。金額などは整数で持ち、小数の丸め差を持ち込まない
 * - 配列の順序は意味を持つので並べ替えない（集合を表すなら呼び出し側で先にソートする）
 */
export class CanonicalJsonError extends Error {
  constructor(message: string, readonly path: string) { super(`${message} (at ${path || '$'})`); this.name = 'CanonicalJsonError'; }
}

export function canonicalize(value: unknown): string {
  const seen = new Set<object>();
  const walk = (x: unknown, path: string): string => {
    if (x === null) return 'null';
    switch (typeof x) {
      case 'string': return JSON.stringify(assertWellFormed(x, path));
      case 'boolean': return x ? 'true' : 'false';
      case 'number':
        if (!Number.isFinite(x)) throw new CanonicalJsonError('non-finite number', path);
        return Object.is(x, -0) ? '0' : String(x);
      case 'object': {
        if (seen.has(x)) throw new CanonicalJsonError('circular reference', path);
        const proto = Object.getPrototypeOf(x);
        if (!Array.isArray(x) && proto !== Object.prototype && proto !== null) throw new CanonicalJsonError(`unsupported object (${(x as object).constructor?.name ?? 'unknown'})`, path);
        seen.add(x);
        try {
          if (Array.isArray(x)) {
            const items: string[] = [];
            for (let i = 0; i < x.length; i++) {
              const itemPath = `${path}[${i}]`;
              if (!Object.hasOwn(x, i)) throw new CanonicalJsonError('sparse array item', itemPath);
              items.push(walk(x[i], itemPath));
            }
            return `[${items.join(',')}]`;
          }
          const keys = Object.keys(x).sort(); // 既定の sort は UTF-16 コード単位順
          return `{${keys.map((k) => `${JSON.stringify(assertWellFormed(k, path))}:${walk((x as Record<string, unknown>)[k], `${path}.${k}`)}`).join(',')}}`;
        } finally { seen.delete(x); }
      }
      default: throw new CanonicalJsonError(`unsupported type ${typeof x}`, path); // undefined / bigint / function / symbol
    }
  };
  return walk(value, '');
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
/** 単独のサロゲートを含まない（UTF-8 にしても化けない）文字列か。String#isWellFormed は ES2024 なので、古い lib でも動く正規表現で判定する。 */
export const isWellFormedString = (s: string): boolean => !LONE_SURROGATE.test(s);
/** 単独のサロゲート（壊れた文字列）は UTF-8 にすると U+FFFD に化け、環境でハッシュが変わるので拒否する。 */
function assertWellFormed(s: string, path: string): string {
  if (!isWellFormedString(s)) throw new CanonicalJsonError('string contains a lone surrogate', path);
  return s;
}

export const sha256Hex = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('hex');
/** 内容ハッシュ。`sha256:` の接頭辞でアルゴリズムを明示する（将来の変更に備える）。 */
export const hashOf = (value: unknown): string => `sha256:${sha256Hex(canonicalize(value))}`;

/** 構造の等価判定（キー順・空白に依存しない）。 */
export const deepEqualCanonical = (a: unknown, b: unknown): boolean => canonicalize(a) === canonicalize(b);

/** 追加（add）・削除（remove）・置換（replace）。無い側の値は省略する（undefined を入れると正規化 JSON にできない）。 */
export type JsonDiff = { path: string; op: 'add' | 'remove' | 'replace'; before?: unknown; after?: unknown };
/** 2 つの JSON の差分を JSON Pointer 風のパスで列挙する（再実行の差分比較用）。配列は添字で比較する。 */
export function diffJson(before: unknown, after: unknown, path = ''): JsonDiff[] {
  const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
  if (Array.isArray(before) && Array.isArray(after)) {
    const out: JsonDiff[] = [];
    for (let i = 0; i < Math.max(before.length, after.length); i++) {
      if (i >= before.length) out.push({ path: `${path}/${i}`, op: 'add', after: after[i] });
      else if (i >= after.length) out.push({ path: `${path}/${i}`, op: 'remove', before: before[i] });
      else out.push(...diffJson(before[i], after[i], `${path}/${i}`));
    }
    return out;
  }
  if (isObj(before) && isObj(after)) {
    const out: JsonDiff[] = [];
    for (const k of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()) {
      const p = `${path}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`;
      if (!Object.hasOwn(before, k)) out.push({ path: p, op: 'add', after: after[k] });
      else if (!Object.hasOwn(after, k)) out.push({ path: p, op: 'remove', before: before[k] });
      else out.push(...diffJson(before[k], after[k], p));
    }
    return out;
  }
  return canonicalize(before) === canonicalize(after) ? [] : [{ path, op: 'replace', before, after }];
}
