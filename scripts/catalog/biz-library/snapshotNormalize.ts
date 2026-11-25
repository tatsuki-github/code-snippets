// スナップショット・ゴールデンファイル用に、毎回変わる値を置き換えて安定した文字列にする。
// - UUID / ULID / ISO 日時 / Unix 時刻（ミリ秒）/ JWT / 長い 16 進トークン / localhost のポートを <UUID-1> のような名前へ
//   同じ値は同じ名前になるので「同じ ID を指している」関係はスナップショットに残る
// - キーを並べ替え、Map / Set / Date / undefined / bigint / 循環参照も文字にする
// - 小数は桁をそろえる（0.1 + 0.2 の揺れを吸収）

export type Rule = { name: string; pattern: RegExp };

export const DEFAULT_RULES: Rule[] = [
  {
    name: 'JWT',
    pattern: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g,
  },
  {
    name: 'UUID',
    pattern: /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi,
  },
  { name: 'ULID', pattern: /\b[0-7][0-9A-HJKMNP-TV-Z]{25}\b/g },
  {
    name: 'DATE',
    pattern: /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?\b/g,
  },
  { name: 'HEX', pattern: /\b[0-9a-f]{32,}\b/gi },
  {
    name: 'PORT',
    pattern: /(?<=\b(?:localhost|127\.0\.0\.1|\[::1\]):)\d{2,5}\b/g,
  },
];

export type NormalizeOptions = {
  rules?: Rule[];
  /** このキーの値は中身に関係なく名前へ置き換える（id・createdAt など） */
  maskKeys?: (string | RegExp)[];
  /** 数値のこのキーが 2001〜2100 年のミリ秒時刻なら <TS-n> にする（既定: キー名が At / _at / time / timestamp で終わるもの） */
  timestampKeys?: RegExp;
  /** 小数の桁数（既定 10。null で丸めない） */
  precision?: number | null;
  /** 取り除くキー */
  dropKeys?: (string | RegExp)[];
  indent?: number;
};

const keyMatch = (k: string, list: (string | RegExp)[] = []) => list.some((p) => (typeof p === 'string' ? p === k : p.test(k)));

export function normalizeSnapshot(value: unknown, opts: NormalizeOptions = {}): string {
  const rules = opts.rules ?? DEFAULT_RULES;
  const names = new Map<string, Map<string, string>>(); // ルール名 → 元の値 → 置き換え後
  const nameOf = (rule: string, raw: string) => {
    let m = names.get(rule);
    if (!m) names.set(rule, (m = new Map()));
    let n = m.get(raw);
    if (!n) m.set(raw, (n = `<${rule}-${m.size + 1}>`));
    return n;
  };
  const scrub = (s: string) => {
    for (const r of rules) {
      const re = new RegExp(r.pattern.source, r.pattern.flags.includes('g') ? r.pattern.flags : r.pattern.flags + 'g');
      s = s.replace(re, (m) => nameOf(r.name, r.name === 'UUID' || r.name === 'HEX' ? m.toLowerCase() : m));
    }
    return s;
  };
  const tsKeys = opts.timestampKeys ?? /(?:At|_at|[Tt]ime|[Tt]imestamp)$/;
  const precision = opts.precision === undefined ? 10 : opts.precision;
  const seen = new WeakSet<object>();

  const walk = (v: unknown, key: string | null): unknown => {
    if (key !== null && keyMatch(key, opts.maskKeys)) return v === null || v === undefined ? v : nameOf(key.toUpperCase(), stableKey(v));
    if (typeof v === 'string') return scrub(v);
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return `[${v}]`;
      if (key !== null && tsKeys.test(key) && Number.isInteger(v) && v >= 978_307_200_000 && v < 4_102_444_800_000) return nameOf('TS', String(v));
      if (precision !== null && !Number.isInteger(v)) return Number(v.toFixed(precision));
      return Object.is(v, -0) ? 0 : v;
    }
    if (typeof v === 'bigint') return `${v}n`;
    if (v === undefined) return '[undefined]';
    if (typeof v === 'function') return `[Function ${v.name || 'anonymous'}]`;
    if (typeof v === 'symbol') return `[${String(v)}]`;
    if (v === null || typeof v !== 'object') return v;
    if (v instanceof Date) return Number.isNaN(v.getTime()) ? '[Invalid Date]' : nameOf('DATE', v.toISOString());
    if (seen.has(v)) return '[Circular]';
    seen.add(v);
    try {
      if (v instanceof Error) return { '[Error]': v.name, message: scrub(v.message) };
      if (v instanceof Map)
        return {
          '[Map]': [...v.entries()].map(([k, x]) => [walk(k, null), walk(x, typeof k === 'string' ? k : null)]).sort((a, b) => cmp(JSON.stringify(a[0]), JSON.stringify(b[0]))),
        };
      if (v instanceof Set)
        return {
          '[Set]': [...v].map((x) => walk(x, null)).sort((a, b) => cmp(JSON.stringify(a), JSON.stringify(b))),
        };
      if (Array.isArray(v)) return v.map((x) => walk(x, null));
      if (ArrayBuffer.isView(v)) return `[${v.constructor.name} ${Array.from(v as unknown as ArrayLike<number>).join(',')}]`;
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v).sort(cmp)) {
        if (keyMatch(k, opts.dropKeys)) continue;
        out[k] = walk((v as Record<string, unknown>)[k], k);
      }
      return out;
    } finally {
      seen.delete(v); // 同じオブジェクトを別の場所から参照するのは循環ではない
    }
  };
  if (typeof value === 'string') return scrub(value);
  return JSON.stringify(walk(value, null), null, opts.indent ?? 2);
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const stableKey = (v: unknown) => (typeof v === 'object' ? JSON.stringify(v) : String(v));
