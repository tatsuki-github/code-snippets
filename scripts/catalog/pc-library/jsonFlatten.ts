/**
 * 入れ子の JSON と表（CSV・スプレッドシート・DB の列）の相互変換
 *
 * - flatten: { customer: { name: 'A' }, tags: ['x'] } → { 'customer.name': 'A', 'tags[0]': 'x' }。
 *   キーに区切り文字・[ ]・\ が含まれていてもエスケープして、unflatten で必ず元に戻る
 * - 配列の扱い: index（tags[0]）/ join（"x;y" の 1 列）/ json（JSON 文字列の 1 列）を選べる。空の {} と [] も失わない
 * - explode: 配列の要素ごとに行を分ける（明細行つきの注文 → 明細ごとの行。親の列は各行にくり返す）
 * - toRows: 複数のオブジェクトを平らにして、全行の列をそろえる（列の順は初めて現れた順）
 * - __proto__ / constructor / prototype のキーは unflatten で拒否（プロトタイプ汚染の防止）
 */

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Flat = Record<string, Json>;

export interface FlattenOptions {
  separator?: string;
  arrays?: 'index' | 'join' | 'json';
  joinWith?: string;
  /** これより深い入れ子は JSON 文字列のまま 1 列にする */
  maxDepth?: number;
}

const escapeKey = (k: string, sep: string) => k.replace(/[\\[\]]/g, (c) => `\\${c}`).split(sep).join(`\\${sep}`);

export function flatten(value: Json, opts: FlattenOptions = {}): Flat {
  const { separator = '.', arrays = 'index', joinWith = ';', maxDepth = 32 } = opts;
  if (separator.length !== 1 || separator === '\\' || separator === '[' || separator === ']') throw new RangeError('separator must be one character other than \\ [ ]');
  const out: Flat = {};
  const walk = (v: Json, path: string, depth: number, root = false) => {
    if (v !== null && typeof v === 'object' && depth >= maxDepth) {
      out[path] = JSON.stringify(v);
      return;
    }
    if (Array.isArray(v)) {
      if (arrays === 'json') out[path] = JSON.stringify(v);
      else if (arrays === 'join' && v.every((x) => x === null || typeof x !== 'object')) out[path] = v.map((x) => (x === null ? '' : String(x))).join(joinWith);
      else if (v.length === 0) out[path] = [];
      else v.forEach((x, i) => walk(x, `${path}[${i}]`, depth + 1));
      return;
    }
    if (v !== null && typeof v === 'object') {
      const keys = Object.keys(v);
      if (keys.length === 0 && !root) out[path] = {};
      // 根の直下だけ区切り文字を付けない（空文字のキーも正しく区別する）
      for (const k of keys) walk(v[k]!, root ? escapeKey(k, separator) : `${path}${separator}${escapeKey(k, separator)}`, depth + 1);
      return;
    }
    out[path] = v;
  };
  walk(value, '', 0, true);
  return out;
}

/** "a.b[0]\\.c" を ["a", "b", 0, ".c"] に分ける */
export function parsePath(path: string, separator = '.'): (string | number)[] {
  const parts: (string | number)[] = [];
  let cur = '';
  let open = false; // 区切り文字の後など、要素（空文字でもよい）が始まっている
  for (let i = 0; i < path.length; i++) {
    const c = path[i]!;
    if (c === '\\' && i + 1 < path.length) {
      cur += path[++i];
      open = true;
    } else if (c === separator) {
      parts.push(cur);
      cur = '';
      open = true;
    } else if (c === '[') {
      const end = path.indexOf(']', i);
      const idx = path.slice(i + 1, end);
      if (end < 0 || !/^\d+$/.test(idx)) throw new SyntaxError(`invalid array index in "${path}"`);
      if (open) parts.push(cur);
      cur = '';
      open = false;
      parts.push(Number(idx));
      i = end;
      if (path[i + 1] === separator) {
        i++;
        open = true;
      }
    } else {
      cur += c;
      open = true;
    }
  }
  if (open || parts.length === 0) parts.push(cur);
  return parts;
}

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

export function unflatten(flat: Flat, { separator = '.' }: { separator?: string } = {}): Json {
  if ('' in flat && Object.keys(flat).length === 1) return flat['']!;
  let root: Json = {};
  for (const [path, value] of Object.entries(flat)) {
    const parts = parsePath(path, separator);
    if (typeof parts[0] === 'number' && Object.keys(root as object).length === 0 && !Array.isArray(root)) root = [];
    let node: Json = root;
    for (let i = 0; i < parts.length; i++) {
      const key = parts[i]!;
      if (typeof key === 'string' && FORBIDDEN.has(key)) throw new SyntaxError(`forbidden key: ${key}`);
      const last = i === parts.length - 1;
      const container = node as Record<string | number, Json>;
      if (last) container[key] = value;
      else {
        const nextIsIndex = typeof parts[i + 1] === 'number';
        const existing = container[key];
        if (existing === undefined || existing === null || typeof existing !== 'object') container[key] = nextIsIndex ? [] : {};
        node = container[key]!;
      }
    }
  }
  return root;
}

/** 配列 path の要素ごとに行を分ける。要素がオブジェクトなら "path.列" として展開する */
export function explode(row: Record<string, Json>, path: string, opts: FlattenOptions = {}): Flat[] {
  const sep = opts.separator ?? '.';
  const parts = parsePath(path, sep);
  let arr: Json | undefined = row as Json;
  for (const p of parts) arr = arr && typeof arr === 'object' ? (arr as Record<string | number, Json>)[p] : undefined;
  const rest = structuredClone(row) as Record<string, Json>;
  // 親の行から対象の配列を取り除く
  let parent: Json = rest as Json;
  for (const p of parts.slice(0, -1)) parent = (parent as Record<string | number, Json>)[p]!;
  if (parent && typeof parent === 'object') delete (parent as Record<string | number, Json>)[parts[parts.length - 1]!];
  const base = flatten(rest, opts);
  if (!Array.isArray(arr) || arr.length === 0) return [{ ...base, [path]: null }];
  return arr.map((item, i) => ({ ...base, [`${path}#`]: i, ...(item !== null && typeof item === 'object' ? Object.fromEntries(Object.entries(flatten(item, opts)).map(([k, v]) => [`${path}${sep}${k}`, v])) : { [path]: item }) }));
}

/** 複数の行を平らにして列をそろえる（無い列は null） */
export function toRows(items: Json[], opts: FlattenOptions = {}): { columns: string[]; rows: Json[][] } {
  const flats = items.map((x) => flatten(x, opts));
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const f of flats) for (const k of Object.keys(f)) if (!seen.has(k)) {
    seen.add(k);
    columns.push(k);
  }
  return { columns, rows: flats.map((f) => columns.map((c) => (c in f ? f[c]! : null))) };
}
