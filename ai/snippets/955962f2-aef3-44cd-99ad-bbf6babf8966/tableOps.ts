// 表データ（オブジェクトの配列）の結合・集計・ピボット・重複除去・並べ替え・型の推定。値の扱いは SQL に合わせる。
export type Row = Record<string, unknown>;

const isNil = (v: unknown): v is null | undefined => v === null || v === undefined;
const tag = (v: unknown): string => {
  if (typeof v === 'number') return Number.isNaN(v) ? 'nan' : Object.is(v, -0) ? 'n:0' : `n:${v}`;
  if (typeof v === 'bigint') return `n:${v}`;
  if (v instanceof Date) return `d:${v.getTime()}`;
  if (typeof v === 'object' && v !== null) return `j:${stable(v)}`;
  return `${typeof v === 'string' ? 's' : typeof v === 'boolean' ? 'b' : 'x'}:${String(v)}`;
};
const stable = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v instanceof Date) return `d:${v.getTime()}`;
  if (typeof v === 'object' && v !== null) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Row)[k])}`).join(',')}}`;
  return tag(v);
};
/** 列の値の組を 1 つの文字列にする。数値の 1 と文字列の "1" は別。1 つでも null / undefined なら null（SQL の結合では一致しない）。 */
const keyOrNull = (row: Row, cols: string[]): string | null => {
  const parts: string[] = [];
  for (const c of cols) {
    const v = row[c];
    if (isNil(v)) return null;
    parts.push(tag(v));
  }
  return JSON.stringify(parts);
};
/** null も 1 つの値として扱うキー（GROUP BY・重複除去用）。 */
const keyWithNull = (row: Row, cols: string[]): string => JSON.stringify(cols.map((c) => (isNil(row[c]) ? 'null' : tag(row[c]))));

// ---------------------------------------------------------------- 結合
export type JoinHow = 'inner' | 'left' | 'right' | 'full';
export interface JoinOptions {
  /** 結合の列。同じ名前なら 'id' か ['a','b']、名前が違うなら [{ left: 'user_id', right: 'id' }]。 */
  on: string | string[] | { left: string; right: string }[];
  how?: JoinHow;
  /** 右側の列名が左側と重なったときに付ける接尾辞。 */
  suffix?: string;
  /** 表が空でも出力に含めたい列（行から分かる列に足される）。空の表との外部結合で、列がそろうようにする。 */
  leftColumns?: string[];
  rightColumns?: string[];
}
/** ハッシュ結合。null のキーは一致しない（SQL と同じ）。多対多は全組み合わせ。列名の衝突は suffix で解決する。 */
export const joinRows = (left: Row[], right: Row[], { on, how = 'inner', suffix = '_right', leftColumns = [], rightColumns = [] }: JoinOptions): Row[] => {
  const pairs = (Array.isArray(on) ? on : [on]).map((p) => (typeof p === 'string' ? { left: p, right: p } : p));
  if (pairs.length === 0) throw new Error('on に結合の列を指定してください');
  const lcols = pairs.map((p) => p.left);
  const rcols = pairs.map((p) => p.right);
  const leftCols = [...new Set([...leftColumns, ...left.flatMap((r) => Object.keys(r))])];
  const rightCols = [...new Set([...rightColumns, ...right.flatMap((r) => Object.keys(r))])];
  const sameKey = new Set(pairs.filter((p) => p.left === p.right).map((p) => p.left));
  const leftSet = new Set(leftCols);
  const rename = new Map<string, string>();
  for (const c of rightCols) {
    if (sameKey.has(c)) continue; // 同名のキー列は 1 列にまとめる
    let name = c;
    while (leftSet.has(name) || [...rename.values()].includes(name)) name += suffix;
    rename.set(c, name);
  }
  const build = new Map<string, number[]>();
  right.forEach((r, i) => {
    const k = keyOrNull(r, rcols);
    if (k !== null) (build.get(k) ?? build.set(k, []).get(k)!).push(i);
  });
  const matchedRight = new Set<number>();
  const out: Row[] = [];
  const merge = (l: Row | null, r: Row | null): Row => {
    const o: Row = {};
    for (const c of leftCols) o[c] = l ? l[c] : null;
    for (const [c, name] of rename) o[name] = r ? r[c] : null;
    if (!l) for (const p of pairs) if (p.left === p.right) o[p.left] = r![p.right]; // 右だけの行は右のキーを入れる
    return o;
  };
  for (const l of left) {
    const k = keyOrNull(l, lcols);
    const hits = k === null ? undefined : build.get(k);
    if (hits) for (const i of hits) {
      matchedRight.add(i);
      out.push(merge(l, right[i]!));
    } else if (how === 'left' || how === 'full') out.push(merge(l, null));
  }
  if (how === 'right' || how === 'full') right.forEach((r, i) => { if (!matchedRight.has(i)) out.push(merge(null, r)); });
  return out;
};

// ---------------------------------------------------------------- 集計
export type AggSpec = { op: 'count'; col?: string } | { op: 'countDistinct' | 'sum' | 'avg' | 'min' | 'max' | 'first' | 'last' | 'collect'; col: string };
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'bigint' ? Number(v) : null);
const cmp = (a: unknown, b: unknown): number => {
  const na = num(a);
  const nb = num(b);
  if (na !== null && nb !== null) return na - nb;
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  return a! < b! ? -1 : a! > b! ? 1 : 0;
};
const rank = (v: unknown): number => (typeof v === 'number' || typeof v === 'bigint' ? 1 : typeof v === 'string' ? 2 : typeof v === 'boolean' ? 3 : 4);
const aggregate = (rows: Row[], spec: AggSpec): unknown => {
  if (spec.op === 'count') return spec.col === undefined ? rows.length : rows.filter((r) => !isNil(r[spec.col!])).length;
  const vals = rows.map((r) => r[spec.col]).filter((v) => !isNil(v));
  switch (spec.op) {
    case 'countDistinct': return new Set(vals.map(tag)).size;
    case 'sum': { const n = vals.map(num).filter((x): x is number => x !== null); return n.length ? n.reduce((a, b) => a + b, 0) : null; }
    case 'avg': { const n = vals.map(num).filter((x): x is number => x !== null); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null; }
    case 'min': return vals.length ? vals.reduce((a, b) => (cmp(b, a) < 0 ? b : a)) : null;
    case 'max': return vals.length ? vals.reduce((a, b) => (cmp(b, a) > 0 ? b : a)) : null;
    case 'first': return vals.length ? vals[0] : null;
    case 'last': return vals.length ? vals[vals.length - 1] : null;
    case 'collect': return vals;
  }
};
/** GROUP BY。null のキーは 1 つのグループにまとまる。sum / avg は数値以外と null を無視し、該当がなければ null。結果の順序は初出順。 */
export const groupBy = (rows: Row[], by: string[], aggs: Record<string, AggSpec>): Row[] => {
  const groups = new Map<string, { keys: Row; rows: Row[] }>();
  for (const r of rows) {
    const k = keyWithNull(r, by);
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { keys: Object.fromEntries(by.map((c) => [c, isNil(r[c]) ? null : r[c]])), rows: [] }));
    g.rows.push(r);
  }
  if (by.length === 0 && groups.size === 0) groups.set('[]', { keys: {}, rows: [] }); // GROUP BY なしの集計は、空でも 1 行
  return [...groups.values()].map((g) => ({ ...g.keys, ...Object.fromEntries(Object.entries(aggs).map(([name, spec]) => [name, aggregate(g.rows, spec)])) }));
};

export interface PivotOptions {
  index: string[];
  /** この列の値が、新しい列の名前になる。 */
  columns: string;
  values: string;
  agg?: 'sum' | 'count' | 'avg' | 'min' | 'max' | 'first';
  /** セルが空のときの値（既定 null）。 */
  fill?: unknown;
  sortColumns?: boolean;
}
/** 縦持ち → 横持ち。 */
export const pivot = (rows: Row[], { index, columns, values, agg = 'sum', fill = null, sortColumns = false }: PivotOptions): Row[] => {
  const colNames: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const n = isNil(r[columns]) ? 'null' : String(r[columns]);
    if (!seen.has(n)) {
      seen.add(n);
      colNames.push(n);
    }
  }
  if (sortColumns) colNames.sort();
  if (index.some((c) => colNames.includes(c))) throw new Error('index の列名と、新しい列の名前が重なっています');
  const cells = new Map<string, Row[]>();
  const heads = new Map<string, Row>();
  for (const r of rows) {
    const rk = keyWithNull(r, index);
    if (!heads.has(rk)) heads.set(rk, Object.fromEntries(index.map((c) => [c, isNil(r[c]) ? null : r[c]])));
    const ck = `${rk}\u0000${isNil(r[columns]) ? 'null' : String(r[columns])}`;
    (cells.get(ck) ?? cells.set(ck, []).get(ck)!).push(r);
  }
  return [...heads.entries()].map(([rk, head]) => {
    const o: Row = { ...head };
    for (const n of colNames) {
      const rs = cells.get(`${rk}\u0000${n}`);
      o[n] = rs ? aggregate(rs, agg === 'count' ? { op: 'count', col: values } : { op: agg, col: values }) : fill;
    }
    return o;
  });
};
/** 横持ち → 縦持ち。 */
export const unpivot = (rows: Row[], { id, columns, nameKey = 'variable', valueKey = 'value' }: { id: string[]; columns: string[]; nameKey?: string; valueKey?: string }): Row[] =>
  rows.flatMap((r) => columns.map((c) => ({ ...Object.fromEntries(id.map((i) => [i, r[i]])), [nameKey]: c, [valueKey]: r[c] })));

// ---------------------------------------------------------------- 重複除去・並べ替え
/** 重複の除去。by を省略すると全列で比べる。keep: 'first'（既定）は最初、'last' は最後の行を残す（順序は残した行の位置）。 */
export const dedupeRows = (rows: Row[], { by, keep = 'first' }: { by?: string[]; keep?: 'first' | 'last' } = {}): Row[] => {
  const keyOf = (r: Row) => (by ? keyWithNull(r, by) : stable(r));
  if (keep === 'first') {
    const seen = new Set<string>();
    return rows.filter((r) => {
      const k = keyOf(r);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const last = new Map<string, number>();
  rows.forEach((r, i) => last.set(keyOf(r), i));
  return rows.filter((r, i) => last.get(keyOf(r)) === i);
};
export type SortSpec = string | { key: string; dir?: 'asc' | 'desc'; nulls?: 'first' | 'last' };
/** 安定な並べ替え。数値は数として、文字列は文字コード順。型が混ざっても数 < 文字列 < 真偽値。null は既定で最後（dir に関係なく）。 */
export const sortRows = (rows: Row[], specs: SortSpec[]): Row[] => {
  const s = specs.map((x) => (typeof x === 'string' ? { key: x, dir: 'asc' as const, nulls: 'last' as const } : { key: x.key, dir: x.dir ?? 'asc', nulls: x.nulls ?? 'last' }));
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => {
      for (const { key, dir, nulls } of s) {
        const va = a.r[key];
        const vb = b.r[key];
        if (isNil(va) || isNil(vb)) {
          if (isNil(va) && isNil(vb)) continue;
          return (isNil(va) ? 1 : -1) * (nulls === 'last' ? 1 : -1);
        }
        const c = cmp(va, vb);
        if (c !== 0) return dir === 'desc' ? -c : c;
      }
      return a.i - b.i;
    })
    .map((x) => x.r);
};

// ---------------------------------------------------------------- 型の推定（CSV など、すべて文字列の表向け）
export type ColumnType = 'integer' | 'number' | 'boolean' | 'date' | 'datetime' | 'string' | 'empty';
export interface ColumnProfile {
  name: string;
  type: ColumnType;
  nullable: boolean;
  /** 空・null の数。 */
  empty: number;
  /** 値の種類の数（文字列として）。 */
  distinct: number;
  /** 検出された型の内訳（string になった理由が分かる）。 */
  kinds: Partial<Record<ColumnType, number>>;
  min?: number;
  max?: number;
  examples: string[];
}
const isValidDate = (y: number, m: number, d: number): boolean => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const kindOf = (s: string): Exclude<ColumnType, 'empty'> => {
  const t = s.trim();
  if (/^[+-]?(0|[1-9]\d*)$/.test(t)) return Math.abs(Number(t)) <= Number.MAX_SAFE_INTEGER ? 'integer' : 'string'; // 桁あふれは文字列（ID など）
  if (/^[+-]?((0|[1-9]\d*)\.\d+|\.\d+|(0|[1-9]\d*)\.?)([eE][+-]?\d+)?$/.test(t) && Number.isFinite(Number(t))) return 'number'; // 先頭 0 の郵便番号・電話番号は数にしない
  if (/^(true|false)$/i.test(t)) return 'boolean';
  let m = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(t);
  if (m && isValidDate(+m[1]!, +m[2]!, +m[3]!)) return 'date';
  m = /^(\d{4})-(\d{2})-(\d{2})[T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(t);
  if (m && isValidDate(+m[1]!, +m[2]!, +m[3]!)) return 'datetime';
  return 'string';
};
/** 列ごとの型・空の数・種類の数を調べる。整数と小数が混ざれば number、それ以外の混在は string。 */
export const inferSchema = (rows: Row[], { emptyValues = ['', 'null', 'NULL', 'NA', 'N/A', 'nan', 'NaN'], sampleLimit = 100_000 }: { emptyValues?: string[]; sampleLimit?: number } = {}): ColumnProfile[] => {
  const names = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const empties = new Set(emptyValues);
  return names.map((name) => {
    const kinds: Partial<Record<ColumnType, number>> = {};
    const distinct = new Set<string>();
    let empty = 0;
    let min: number | undefined;
    let max: number | undefined;
    const examples: string[] = [];
    rows.slice(0, sampleLimit).forEach((r) => {
      const v = r[name];
      const s = isNil(v) ? '' : String(v);
      if (empties.has(s.trim())) {
        empty++;
        return;
      }
      const k = typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v === 'boolean' ? 'boolean' : kindOf(s);
      kinds[k] = (kinds[k] ?? 0) + 1;
      if (distinct.size < 10_000) distinct.add(s);
      if (k === 'integer' || k === 'number') {
        const n = Number(s);
        min = min === undefined ? n : Math.min(min, n);
        max = max === undefined ? n : Math.max(max, n);
      }
      if (examples.length < 3 && !examples.includes(s)) examples.push(s);
    });
    const present = Object.keys(kinds) as ColumnType[];
    let type: ColumnType = 'empty';
    if (present.length === 1) type = present[0]!;
    else if (present.length === 2 && present.includes('integer') && present.includes('number')) type = 'number';
    else if (present.length > 1) type = 'string';
    return { name, type, nullable: empty > 0, empty, distinct: distinct.size, kinds, ...(min === undefined ? {} : { min, max }), examples };
  });
};
