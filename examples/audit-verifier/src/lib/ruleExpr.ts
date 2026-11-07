/**
 * 3 値論理（確定／未確定）の式言語と評価器（純粋・決定論的）。ルールを JSON のデータとして持ち、版管理・署名・人間可読化できる。
 * - 実行時刻・乱数・外部通信・環境変数に触れない（test/purity.test.ts が静的に検査する）
 * - 3 値論理（Kleene）: 値が「未確定／欠損」なら結果は unknown。unknown を true/false に“丸めない”。
 *   → 必須入力が欠けた状態が「合格」に流れ込まない（AC-04）。
 * - 整数だけを扱う（金額は円の整数）。小数・安全でない整数は入力検証で拒否する。
 */
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export type Expr =
  | { lit: Json }
  | { ref: string }
  | { op: 'and' | 'or' | 'not' | 'eq' | 'ne' | 'lt' | 'le' | 'gt' | 'ge' | 'in' | 'add' | 'sub' | 'abs' | 'len' | 'get' | 'hasKey'; args: Expr[] }
  | { op: 'any'; over: Expr; as: string; where: Expr }
  | { op: 'all'; over: Expr; as: string; where: Expr }
  | { op: 'count'; over: Expr; as: string; where: Expr }
  | { op: 'sum'; over: Expr; as: string; value: Expr; where?: Expr };

/** 入力値の状態。プレーン値は「確定」、{$state} は未確定／欠損を表す。 */
export type Pending = { $state: 'pending'; reason?: string };
export type Missing = { $state: 'missing' };
export const isTag = (x: unknown): x is Pending | Missing =>
  typeof x === 'object' && x !== null && !Array.isArray(x) && '$state' in x && ((x as { $state: unknown }).$state === 'pending' || (x as { $state: unknown }).$state === 'missing');

export type Ev = { known: true; v: Json } | { known: false; pending: string[] };
const KNOWN = (v: Json): Ev => ({ known: true, v });
const UNKNOWN = (...pending: string[]): Ev => ({ known: false, pending });

/** 式が壊れている／型が合わない。検証済みの入力とルールでは起きない（起きたら結果を返さずに失敗させる）。 */
export class KernelError extends Error {
  constructor(message: string, readonly code: string) { super(message); this.name = 'KernelError'; }
}

export type Scope = { roots: Record<string, Json>; vars: Record<string, { path: string; value: Json }>; reads: Set<string> };

const SEG = /([^.[\]]+)|\[(\d+)\]/g;
function segments(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  for (const m of path.matchAll(SEG)) out.push(m[2] !== undefined ? Number(m[2]) : (m[1] as string));
  return out;
}

function resolveRef(ref: string, s: Scope): Ev {
  const [head = '', ...rest] = (ref.startsWith('$') ? ref.slice(1) : ref).split(/(?=[.[])/);
  const headName = head.replace(/^\./, '');
  let cur: Json;
  let base: string;
  if (ref.startsWith('$')) {
    const b = Object.hasOwn(s.vars, headName) ? s.vars[headName] : undefined;
    if (!b) throw new KernelError(`unbound variable ${ref}`, 'unbound_variable');
    cur = b.value; base = b.path;
  } else {
    if (!Object.hasOwn(s.roots, headName)) throw new KernelError(`unknown root ${headName}`, 'unknown_root');
    cur = s.roots[headName] as Json; base = headName;
  }
  let path = base;
  s.reads.add(path);
  if (isTag(cur)) return UNKNOWN(`${path}:${cur.$state}`);
  for (const seg of segments(rest.join(''))) {
    if (cur === null || typeof cur !== 'object') return UNKNOWN(`${path}.${seg}:missing`);
    const next: Json | undefined = Array.isArray(cur) ? (typeof seg === 'number' ? cur[seg] : undefined) : Object.hasOwn(cur, String(seg)) ? (cur as { [k: string]: Json })[String(seg)] : undefined; // 継承プロパティ（toString 等）を値として読まない
    path = typeof seg === 'number' ? `${path}[${seg}]` : `${path}.${seg}`;
    if (next === undefined) return UNKNOWN(`${path}:missing`);
    s.reads.add(path);
    if (isTag(next)) return UNKNOWN(`${path}:${next.$state}`);
    cur = next;
  }
  return KNOWN(cur);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isInt = (x: Json): x is number => typeof x === 'number' && Number.isSafeInteger(x);
function cmp(a: Json, b: Json, op: string): boolean {
  let c: number;
  if (isInt(a) && isInt(b)) c = a < b ? -1 : a > b ? 1 : 0;
  else if (typeof a === 'string' && typeof b === 'string' && DATE.test(a) && DATE.test(b)) c = a < b ? -1 : a > b ? 1 : 0; // ISO 日付は辞書順＝時系列順
  else throw new KernelError(`cannot order ${typeof a} and ${typeof b}`, 'type_error');
  return op === 'lt' ? c < 0 : op === 'le' ? c <= 0 : op === 'gt' ? c > 0 : c >= 0;
}
const eqJson = (a: Json, b: Json): boolean => {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => eqJson(x, b[i] as Json));
  const ka = Object.keys(a as object).sort(); const kb = Object.keys(b as object).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && eqJson((a as Record<string, Json>)[k] as Json, (b as Record<string, Json>)[k] as Json));
};
const safe = (n: number): number => { if (!Number.isSafeInteger(n)) throw new KernelError('integer overflow', 'overflow'); return n; };
const uniq = (xs: string[]): string[] => [...new Set(xs)].sort();

export function evaluate(e: Expr, s: Scope): Ev {
  if ('lit' in e) return KNOWN(e.lit);
  if ('ref' in e) return resolveRef(e.ref, s);
  switch (e.op) {
    case 'and': case 'or': {
      // Kleene: and は false が、or は true が他の unknown に優先する
      const decisive = e.op === 'or';
      const pend: string[] = [];
      let unknown = false;
      for (const a of e.args) {
        const r = evaluate(a, s);
        if (!r.known) { unknown = true; pend.push(...r.pending); continue; }
        if (typeof r.v !== 'boolean') throw new KernelError(`${e.op} expects boolean`, 'type_error');
        if (r.v === decisive) return KNOWN(decisive);
      }
      return unknown ? UNKNOWN(...uniq(pend)) : KNOWN(!decisive);
    }
    case 'not': {
      const r = evaluate(e.args[0] as Expr, s);
      if (!r.known) return r;
      if (typeof r.v !== 'boolean') throw new KernelError('not expects boolean', 'type_error');
      return KNOWN(!r.v);
    }
    case 'any': case 'all': case 'count': case 'sum': {
      const over = evaluate(e.over, s);
      if (!over.known) return over;
      if (!Array.isArray(over.v)) throw new KernelError(`${e.op} expects array`, 'type_error');
      const basePath = 'ref' in e.over ? pathOfRef(e.over.ref, s) : '~';
      const pend: string[] = []; let unknown = false; let total = 0; let cnt = 0;
      for (let i = 0; i < over.v.length; i++) {
        const inner: Scope = { ...s, vars: { ...s.vars, [e.as]: { path: `${basePath}[${i}]`, value: over.v[i] as Json } } };
        if (e.op === 'sum' && e.where) { // 条件つき合計: 条件が false の要素は足さない（unknown なら合計も unknown）
          const w = evaluate(e.where, inner);
          if (!w.known) { unknown = true; pend.push(...w.pending); continue; }
          if (typeof w.v !== 'boolean') throw new KernelError('sum where must be boolean', 'type_error');
          if (!w.v) continue;
        }
        const r = evaluate(e.op === 'sum' ? e.value : e.where, inner);
        if (!r.known) { unknown = true; pend.push(...r.pending); continue; }
        if (e.op === 'sum') { if (!isInt(r.v)) throw new KernelError('sum expects integers', 'type_error'); total = safe(total + r.v); continue; }
        if (typeof r.v !== 'boolean') throw new KernelError(`${e.op} predicate must be boolean`, 'type_error');
        if (e.op === 'any' && r.v) return KNOWN(true);
        if (e.op === 'all' && !r.v) return KNOWN(false);
        if (e.op === 'count' && r.v) cnt++;
      }
      if (e.op === 'count') return unknown ? UNKNOWN(...uniq(pend)) : KNOWN(cnt);
      if (unknown) return UNKNOWN(...uniq(pend));
      return KNOWN(e.op === 'any' ? false : e.op === 'all' ? true : total);
    }
    default: {
      const rs = e.args.map((a) => evaluate(a, s));
      const bad = rs.filter((r): r is Extract<Ev, { known: false }> => !r.known);
      if (e.op === 'hasKey') { // 辞書にキーがあるか。辞書自体が未確定なら unknown、キーが無いのは「未定義」という確定した事実
        if (bad.length) return UNKNOWN(...uniq(bad.flatMap((b) => b.pending)));
        const [o, k] = rs as [Extract<Ev, { known: true }>, Extract<Ev, { known: true }>];
        if (o.v === null || typeof o.v !== 'object' || Array.isArray(o.v) || typeof k.v !== 'string') throw new KernelError('hasKey expects (object, string)', 'type_error');
        return KNOWN(Object.prototype.hasOwnProperty.call(o.v, k.v));
      }
      if (bad.length) return UNKNOWN(...uniq(bad.flatMap((b) => b.pending)));
      const a = rs.map((r) => (r as Extract<Ev, { known: true }>).v);
      switch (e.op) {
        case 'eq': return KNOWN(eqJson(a[0] as Json, a[1] as Json));
        case 'ne': return KNOWN(!eqJson(a[0] as Json, a[1] as Json));
        case 'lt': case 'le': case 'gt': case 'ge': return KNOWN(cmp(a[0] as Json, a[1] as Json, e.op));
        case 'in': { if (!Array.isArray(a[1])) throw new KernelError('in expects array', 'type_error'); return KNOWN(a[1].some((x) => eqJson(x, a[0] as Json))); }
        case 'add': { if (!a.every(isInt)) throw new KernelError('add expects integers', 'type_error'); return KNOWN(safe((a as number[]).reduce((x, y) => x + y, 0))); }
        case 'sub': { if (!isInt(a[0] as Json) || !isInt(a[1] as Json)) throw new KernelError('sub expects integers', 'type_error'); return KNOWN(safe((a[0] as number) - (a[1] as number))); }
        case 'abs': { if (!isInt(a[0] as Json)) throw new KernelError('abs expects integer', 'type_error'); return KNOWN(Math.abs(a[0] as number)); }
        case 'len': { const x = a[0]; if (!Array.isArray(x) && typeof x !== 'string') throw new KernelError('len expects array|string', 'type_error'); return KNOWN(x.length); }
        case 'get': {
          const [o, k] = a as [Json, Json];
          if (o === null || typeof o !== 'object' || Array.isArray(o) || typeof k !== 'string') throw new KernelError('get expects (object, string)', 'type_error');
          return Object.prototype.hasOwnProperty.call(o, k) ? KNOWN((o as Record<string, Json>)[k] as Json) : UNKNOWN(`get:${k}:missing`);
        }
        default: throw new KernelError(`unknown op ${(e as { op: string }).op}`, 'unknown_op');
      }
    }
  }
}

function pathOfRef(ref: string, s: Scope): string {
  if (!ref.startsWith('$')) return ref;
  const name = ref.slice(1).split(/(?=[.[])/)[0] ?? '';
  const b = Object.hasOwn(s.vars, name) ? s.vars[name] : undefined;
  return b ? b.path + ref.slice(1 + name.length) : ref;
}

/** 式を人間が読める文字列にする（ルール定義書・根拠表示用）。 */
export function exprToText(e: Expr): string {
  if ('lit' in e) return JSON.stringify(e.lit);
  if ('ref' in e) return e.ref;
  if (e.op === 'any' || e.op === 'all') return `${e.op === 'any' ? '少なくとも1件の' : 'すべての'} $${e.as} in ${exprToText(e.over)} で (${exprToText(e.where)})`;
  if (e.op === 'count') return `件数($${e.as} in ${exprToText(e.over)} where ${exprToText(e.where)})`;
  if (e.op === 'sum') return `合計($${e.as} in ${exprToText(e.over)}${e.where ? ` where ${exprToText(e.where)}` : ''} of ${exprToText(e.value)})`;
  if (!('args' in e)) return '?';
  const t = e.args.map(exprToText);
  const infix: Record<string, string> = { eq: '＝', ne: '≠', lt: '＜', le: '≦', gt: '＞', ge: '≧', add: '＋', sub: '－', in: '∈' };
  if (e.op === 'and' || e.op === 'or') return t.map((x) => `(${x})`).join(e.op === 'and' ? ' かつ ' : ' または ');
  if (e.op === 'not') return `not (${t[0]})`;
  if (infix[e.op]) return t.join(` ${infix[e.op]} `);
  return `${e.op}(${t.join(', ')})`;
}

// ---------------------------------------------------------------- ルール定義を書くためのビルダー（出力は素の JSON なのでそのまま保存できる）
export const lit = (v: Json): Expr => ({ lit: v });
export const ref = (path: string): Expr => ({ ref: path });
const op = (name: Extract<Expr, { args: Expr[] }>['op']) => (...args: Expr[]): Expr => ({ op: name, args });
export const and = op('and'), or = op('or'), not = op('not'), eq = op('eq'), ne = op('ne'), lt = op('lt'), le = op('le'), gt = op('gt'), ge = op('ge');
export const inList = op('in'), add = op('add'), sub = op('sub'), abs = op('abs'), len = op('len'), get = op('get'), hasKey = op('hasKey');
export const any = (over: Expr, as: string, where: Expr): Expr => ({ op: 'any', over, as, where });
export const all = (over: Expr, as: string, where: Expr): Expr => ({ op: 'all', over, as, where });
export const count = (over: Expr, as: string, where: Expr): Expr => ({ op: 'count', over, as, where });
export const sum = (over: Expr, as: string, value: Expr, where?: Expr): Expr => (where ? { op: 'sum', over, as, value, where } : { op: 'sum', over, as, value });
