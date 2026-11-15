// JSONPath（RFC 9535）: 親子・子孫・ワイルドカード・添字・スライス・フィルター（比較・論理・存在・関数 length / count / match / search / value）。外部ライブラリなし。
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export interface Node {
  value: Json;
  /** 正規化パス（例: $['store']['book'][0]）。 */
  path: string;
}
export class JsonPathError extends Error {
  constructor(message: string, readonly position?: number) {
    super(position === undefined ? message : `${message}（位置 ${position}）`);
    this.name = 'JsonPathError';
  }
}

type Selector =
  | { t: 'name'; name: string }
  | { t: 'index'; index: number }
  | { t: 'wild' }
  | { t: 'slice'; start: number | null; end: number | null; step: number | null }
  | { t: 'filter'; expr: Logical };
interface Segment {
  descendant: boolean;
  selectors: Selector[];
}
interface Query {
  root: '$' | '@';
  segments: Segment[];
}
type Logical = { k: 'or'; l: Logical; r: Logical } | { k: 'and'; l: Logical; r: Logical } | { k: 'not'; e: Logical } | { k: 'exists'; q: Query } | { k: 'cmp'; op: string; l: Operand; r: Operand } | { k: 'fnLogical'; fn: FnCall };
type Operand = { k: 'lit'; v: Json } | { k: 'query'; q: Query } | { k: 'fnValue'; fn: FnCall };
interface FnCall {
  name: string;
  args: (Logical | Operand | { k: 'nodes'; q: Query })[];
}
const MAX_INT = 2 ** 53 - 1;
const FUNCS: Record<string, { params: ('value' | 'nodes' | 'logical')[]; result: 'value' | 'logical' | 'nodes' }> = {
  length: { params: ['value'], result: 'value' },
  count: { params: ['nodes'], result: 'value' },
  match: { params: ['value', 'value'], result: 'logical' },
  search: { params: ['value', 'value'], result: 'logical' },
  value: { params: ['nodes'], result: 'value' },
};

// ================================================================ 構文解析
class Parser {
  i = 0;
  constructor(readonly s: string, readonly maxDepth = 64) {}
  err(m: string, at = this.i): never {
    throw new JsonPathError(m, at);
  }
  peek(): string {
    return this.s[this.i] ?? '';
  }
  ws(): void {
    while (this.i < this.s.length && ' \t\n\r'.includes(this.s[this.i]!)) this.i++;
  }
  eat(c: string): boolean {
    if (this.s.startsWith(c, this.i)) {
      this.i += c.length;
      return true;
    }
    return false;
  }
  expect(c: string): void {
    if (!this.eat(c)) this.err(`${JSON.stringify(c)} が必要です`);
  }
  parseTop(): Query {
    if (this.s.length === 0 || /\s/.test(this.s[0]!) || /\s/.test(this.s[this.s.length - 1]!)) this.err('クエリの前後に空白は置けません', 0);
    if (!this.eat('$')) this.err('クエリは $ で始めてください', 0);
    const q: Query = { root: '$', segments: this.segments(0) };
    if (this.i < this.s.length) this.err('解釈できない文字があります');
    return q;
  }
  segments(depth: number): Segment[] {
    const out: Segment[] = [];
    for (;;) {
      const save = this.i;
      this.ws();
      const c = this.peek();
      if (c === '[') out.push({ descendant: false, selectors: this.bracket(depth) });
      else if (this.s.startsWith('..', this.i)) {
        this.i += 2;
        if (this.peek() === '[') out.push({ descendant: true, selectors: this.bracket(depth) });
        else if (this.eat('*')) out.push({ descendant: true, selectors: [{ t: 'wild' }] });
        else out.push({ descendant: true, selectors: [{ t: 'name', name: this.shorthand() }] });
      } else if (c === '.') {
        this.i++;
        if (this.eat('*')) out.push({ descendant: false, selectors: [{ t: 'wild' }] });
        else out.push({ descendant: false, selectors: [{ t: 'name', name: this.shorthand() }] });
      } else {
        this.i = save; // 区切りの空白は、セグメントでなければ戻す
        return out;
      }
    }
  }
  shorthand(): string {
    const m = /^[A-Za-z_\u0080-퟿-\u{10ffff}][A-Za-z0-9_\u0080-퟿-\u{10ffff}]*/u.exec(this.s.slice(this.i));
    if (!m) this.err('メンバー名が必要です');
    this.i += m![0].length;
    return m![0];
  }
  bracket(depth: number): Selector[] {
    this.expect('[');
    this.ws();
    const sels: Selector[] = [this.selector(depth)];
    for (;;) {
      this.ws();
      if (this.eat(',')) {
        this.ws();
        sels.push(this.selector(depth));
      } else break;
    }
    this.expect(']');
    return sels;
  }
  int(): number {
    const m = /^-?(0|[1-9][0-9]*)/.exec(this.s.slice(this.i));
    if (!m || m[0] === '-0') this.err('整数が正しくありません');
    const n = Number(m![0]);
    if (Math.abs(n) > MAX_INT) this.err('整数が範囲（±(2^53-1)）を超えています');
    this.i += m![0].length;
    return n;
  }
  selector(depth: number): Selector {
    const c = this.peek();
    if (c === '"' || c === "'") return { t: 'name', name: this.str() };
    if (c === '*') {
      this.i++;
      return { t: 'wild' };
    }
    if (c === '?') {
      this.i++;
      this.ws();
      if (depth >= this.maxDepth) this.err('フィルターの入れ子が深すぎます');
      return { t: 'filter', expr: this.logicalOr(depth + 1) };
    }
    // 添字かスライス
    const isInt = /^-?[0-9]/.test(this.s.slice(this.i));
    const start = isInt ? this.int() : null;
    this.ws();
    if (this.peek() === ':') {
      this.i++;
      this.ws();
      const end = /^-?[0-9]/.test(this.s.slice(this.i)) ? this.int() : null;
      this.ws();
      let step: number | null = null;
      if (this.eat(':')) {
        this.ws();
        if (/^-?[0-9]/.test(this.s.slice(this.i))) step = this.int();
      }
      return { t: 'slice', start, end, step };
    }
    if (start === null) this.err('セレクターが正しくありません');
    return { t: 'index', index: start! };
  }
  str(): string {
    const q = this.s[this.i]!;
    this.i++;
    let out = '';
    for (;;) {
      if (this.i >= this.s.length) this.err('文字列が閉じられていません');
      const c = this.s[this.i]!;
      const cp = this.s.codePointAt(this.i)!;
      if (c === q) {
        this.i++;
        return out;
      }
      if (c === '\\') {
        this.i++;
        const e = this.s[this.i++];
        const simple: Record<string, string> = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', '/': '/', '\\': '\\' };
        if (e !== undefined && Object.prototype.hasOwnProperty.call(simple, e)) out += simple[e];
        else if (e === q) out += q;
        else if (e === 'u') {
          const read = (): number => {
            const h = this.s.slice(this.i, this.i + 4);
            if (!/^[0-9A-Fa-f]{4}$/.test(h)) this.err('\\u の後ろは 16 進数 4 桁です');
            this.i += 4;
            return parseInt(h, 16);
          };
          const u = read();
          if (u >= 0xd800 && u <= 0xdbff) {
            if (this.s.slice(this.i, this.i + 2) !== '\\u') this.err('サロゲートペアが不完全です');
            this.i += 2;
            const lo = read();
            if (lo < 0xdc00 || lo > 0xdfff) this.err('サロゲートペアが正しくありません');
            out += String.fromCharCode(u, lo);
          } else if (u >= 0xdc00 && u <= 0xdfff) this.err('単独の下位サロゲートです');
          else out += String.fromCharCode(u);
        } else this.err('使えないエスケープです');
      } else if (cp < 0x20) this.err('文字列に制御文字は置けません');
      else {
        out += String.fromCodePoint(cp);
        this.i += cp > 0xffff ? 2 : 1;
      }
    }
  }
  // ---- フィルター式
  logicalOr(depth: number): Logical {
    let l = this.logicalAnd(depth);
    for (;;) {
      this.ws();
      if (this.eat('||')) {
        this.ws();
        l = { k: 'or', l, r: this.logicalAnd(depth) };
      } else return l;
    }
  }
  logicalAnd(depth: number): Logical {
    let l = this.basic(depth);
    for (;;) {
      this.ws();
      if (this.eat('&&')) {
        this.ws();
        l = { k: 'and', l, r: this.basic(depth) };
      } else return l;
    }
  }
  basic(depth: number): Logical {
    let not = false;
    if (this.peek() === '!') {
      this.i++;
      this.ws();
      not = true;
    }
    const wrap = (e: Logical) => (not ? ({ k: 'not', e } as Logical) : e);
    if (this.peek() === '(') {
      this.i++;
      this.ws();
      if (depth >= this.maxDepth) this.err('式の入れ子が深すぎます');
      const e = this.logicalOr(depth + 1);
      this.ws();
      this.expect(')');
      return wrap(e);
    }
    // 比較の左辺か、存在テストか
    const left = this.operandOrTest(depth);
    this.ws();
    const op = /^(==|!=|<=|>=|<|>)/.exec(this.s.slice(this.i))?.[1];
    if (op) {
      if (not) this.err('比較の前に ! は置けません');
      this.i += op.length;
      this.ws();
      const l = this.asComparable(left, true);
      const right = this.operandOrTest(depth);
      return { k: 'cmp', op, l, r: this.asComparable(right, false) };
    }
    if (left.k === 'query') {
      if (!left.singularNeeded) return wrap({ k: 'exists', q: left.q });
    }
    if (left.k === 'fn') {
      if (FUNCS[left.fn.name]!.result === 'logical') return wrap({ k: 'fnLogical', fn: left.fn });
      if (FUNCS[left.fn.name]!.result === 'nodes') this.err('NodesType を返す関数は、単独では使えません');
      this.err(`${left.fn.name}() の結果は比較に使うものです（単独のテストには使えません）`);
    }
    return this.err('式が正しくありません');
  }
  /** 比較の被演算子または存在テストになりうるもの（リテラル・クエリ・関数呼び出し）を読む。 */
  operandOrTest(depth: number): { k: 'lit'; v: Json } | { k: 'query'; q: Query; singularNeeded: boolean } | { k: 'fn'; fn: FnCall } {
    const c = this.peek();
    if (c === '$' || c === '@') {
      this.i++;
      const q: Query = { root: c as '$' | '@', segments: this.segments(depth) };
      return { k: 'query', q, singularNeeded: false };
    }
    if (c === '"' || c === "'") return { k: 'lit', v: this.str() };
    const num = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(this.s.slice(this.i));
    if (num && /^(-|[0-9])/.test(c)) {
      const m = num[0];
      if (m === '-' ) this.err('数が正しくありません');
      this.i += m.length;
      return { k: 'lit', v: Number(m) };
    }
    const w = /^[a-z][a-z0-9_]*/.exec(this.s.slice(this.i))?.[0];
    if (w) {
      this.i += w.length;
      if (this.peek() === '(') return { k: 'fn', fn: this.fnCall(w, depth) };
      if (w === 'true') return { k: 'lit', v: true };
      if (w === 'false') return { k: 'lit', v: false };
      if (w === 'null') return { k: 'lit', v: null };
      this.err(`未知の識別子です: ${w}`, this.i - w.length);
    }
    return this.err('式が正しくありません');
  }
  asComparable(x: ReturnType<Parser['operandOrTest']>, _left: boolean): Operand {
    if (x.k === 'lit') return x;
    if (x.k === 'query') {
      if (!isSingular(x.q)) this.err('比較には、単一の値を返すクエリ（名前と添字だけ）を使ってください');
      return { k: 'query', q: x.q };
    }
    if (FUNCS[x.fn.name]!.result !== 'value') this.err(`${x.fn.name}() の結果は比較できません`);
    return { k: 'fnValue', fn: x.fn };
  }
  fnCall(name: string, depth: number): FnCall {
    const spec = FUNCS[name];
    if (!spec) this.err(`未知の関数です: ${name}`, this.i - name.length);
    this.expect('(');
    this.ws();
    const args: FnCall['args'] = [];
    if (this.peek() !== ')') {
      for (;;) {
        const want = spec!.params[args.length];
        if (want === undefined) this.err(`${name}() の引数が多すぎます`);
        args.push(this.arg(want!, depth));
        this.ws();
        if (this.eat(',')) this.ws();
        else break;
      }
    }
    this.expect(')');
    if (args.length !== spec!.params.length) this.err(`${name}() の引数の数が違います`);
    return { name, args };
  }
  arg(want: 'value' | 'nodes' | 'logical', depth: number): FnCall['args'][number] {
    if (want === 'logical') {
      if (depth >= this.maxDepth) this.err('式の入れ子が深すぎます');
      return this.logicalOr(depth + 1);
    }
    const x = this.operandOrTest(depth);
    if (want === 'nodes') {
      if (x.k === 'query') return { k: 'nodes', q: x.q };
      return this.err('この引数にはクエリを指定してください');
    }
    if (x.k === 'lit') return x;
    if (x.k === 'query') {
      if (!isSingular(x.q)) this.err('この引数には、単一の値を返すクエリを指定してください');
      return { k: 'query', q: x.q };
    }
    if (FUNCS[x.fn.name]!.result !== 'value') this.err(`${x.fn.name}() の結果は、この引数には使えません`);
    return { k: 'fnValue', fn: x.fn };
  }
}
const isSingular = (q: Query): boolean => q.segments.every((s) => !s.descendant && s.selectors.length === 1 && (s.selectors[0]!.t === 'name' || s.selectors[0]!.t === 'index'));

// ================================================================ 評価
const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: unknown): v is { [k: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v);
const NOTHING = Symbol('nothing');
type Val = Json | typeof NOTHING;
const normalizedName = (k: string): string => {
  let o = '';
  for (const ch of k) {
    const cp = ch.codePointAt(0)!;
    if (ch === "'") o += "\\'";
    else if (ch === '\\') o += '\\\\';
    else if (ch === '\b') o += '\\b';
    else if (ch === '\f') o += '\\f';
    else if (ch === '\n') o += '\\n';
    else if (ch === '\r') o += '\\r';
    else if (ch === '\t') o += '\\t';
    else if (cp < 0x20) o += `\\u${cp.toString(16).padStart(4, '0')}`;
    else o += ch;
  }
  return `['${o}']`;
};
const deepEq = (a: Json, b: Json): boolean => {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEq(x, b[i]!));
  const ka = Object.keys(a as object);
  return ka.length === Object.keys(b as object).length && ka.every((k) => own(b as object, k) && deepEq((a as Record<string, Json>)[k]!, (b as Record<string, Json>)[k]!));
};
const compareLess = (a: Val, b: Val): boolean => (typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string') ? (a as number | string) < (b as number | string) : false;
const codePointLength = (s: string): number => {
  let n = 0;
  for (const _ of s) n++;
  return n;
};
/** I-Regexp（RFC 9485）を JavaScript の正規表現にする。. は \n \r 以外の任意の 1 文字。 */
const iregexp = (pattern: string, full: boolean): RegExp | null => {
  let out = '';
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === '\\') {
      out += c + (pattern[++i] ?? '');
    } else if (c === '[') {
      inClass = true;
      out += c;
    } else if (c === ']') {
      inClass = false;
      out += c;
    } else if (c === '.' && !inClass) out += '[^\\n\\r]';
    else out += c;
  }
  try {
    return new RegExp(full ? `^(?:${out})$` : out, 'u');
  } catch {
    return null;
  }
};
export interface JsonPathOptions {
  /** 返す節点の上限（既定 100000）。ワイルドカードや .. の組み合わせによる爆発を防ぐ。 */
  maxResults?: number;
  /** 評価で見る節点の総数の上限（既定 5000000）。 */
  maxSteps?: number;
}
class Evaluator {
  steps = 0;
  constructor(readonly root: Json, readonly maxResults: number, readonly maxSteps: number) {}
  tick(n = 1): void {
    this.steps += n;
    if (this.steps > this.maxSteps) throw new JsonPathError('評価の計算量が上限を超えました（クエリが重すぎます）');
  }
  run(q: Query, current: Json | null, start: Node): Node[] {
    let nodes: Node[] = [start];
    void current;
    for (const seg of q.segments) {
      const next: Node[] = [];
      for (const n of nodes) {
        if (seg.descendant) this.descend(n, seg, next);
        else this.apply(n, seg.selectors, next);
      }
      if (next.length > this.maxResults) throw new JsonPathError(`結果が上限（${this.maxResults} 件）を超えました`);
      nodes = next;
    }
    return nodes;
  }
  descend(n: Node, seg: Segment, out: Node[]): void {
    // 文書の順序（節点 → その子孫）。深い入れ子でもスタックを使い切らないよう、明示的なスタックでたどる
    const stack: Node[] = [n];
    while (stack.length) {
      const cur = stack.pop()!;
      this.apply(cur, seg.selectors, out);
      const v = cur.value;
      if (Array.isArray(v)) for (let i = v.length - 1; i >= 0; i--) stack.push({ value: v[i]!, path: `${cur.path}[${i}]` });
      else if (isObj(v)) {
        const keys = Object.keys(v);
        for (let i = keys.length - 1; i >= 0; i--) stack.push({ value: v[keys[i]!]!, path: cur.path + normalizedName(keys[i]!) });
      }
    }
  }
  apply(n: Node, sels: Selector[], out: Node[]): void {
    const v = n.value;
    for (const s of sels) {
      this.tick();
      switch (s.t) {
        case 'name':
          if (isObj(v) && own(v, s.name)) out.push({ value: v[s.name]!, path: n.path + normalizedName(s.name) });
          break;
        case 'index':
          if (Array.isArray(v)) {
            const i = s.index >= 0 ? s.index : v.length + s.index;
            if (i >= 0 && i < v.length) out.push({ value: v[i]!, path: `${n.path}[${i}]` });
          }
          break;
        case 'wild':
          if (Array.isArray(v)) v.forEach((x, i) => out.push({ value: x, path: `${n.path}[${i}]` }));
          else if (isObj(v)) for (const k of Object.keys(v)) out.push({ value: v[k]!, path: n.path + normalizedName(k) });
          break;
        case 'slice':
          if (Array.isArray(v)) this.slice(v, s, n.path, out);
          break;
        case 'filter':
          if (Array.isArray(v)) v.forEach((x, i) => this.filterOne(x, `${n.path}[${i}]`, s.expr, out));
          else if (isObj(v)) for (const k of Object.keys(v)) this.filterOne(v[k]!, n.path + normalizedName(k), s.expr, out);
          break;
      }
    }
  }
  filterOne(x: Json, path: string, expr: Logical, out: Node[]): void {
    this.tick();
    if (this.logical(expr, { value: x, path })) out.push({ value: x, path });
  }
  slice(v: Json[], s: { start: number | null; end: number | null; step: number | null }, path: string, out: Node[]): void {
    const len = v.length;
    const step = s.step ?? 1;
    if (step === 0) return;
    const norm = (i: number) => (i >= 0 ? i : len + i);
    const start = s.start ?? (step >= 0 ? 0 : len - 1);
    const end = s.end ?? (step >= 0 ? len : -len - 1);
    const ns = norm(start);
    const ne = norm(end);
    if (step > 0) {
      const lower = Math.min(Math.max(ns, 0), len);
      const upper = Math.min(Math.max(ne, 0), len);
      for (let i = lower; i < upper; i += step) out.push({ value: v[i]!, path: `${path}[${i}]` });
    } else {
      const upper = Math.min(Math.max(ns, -1), len - 1);
      const lower = Math.min(Math.max(ne, -1), len - 1);
      for (let i = upper; lower < i; i += step) out.push({ value: v[i]!, path: `${path}[${i}]` });
    }
  }
  nodesOf(q: Query, cur: Node): Node[] {
    return this.run(q, null, q.root === '$' ? { value: this.root, path: '$' } : cur);
  }
  logical(e: Logical, cur: Node): boolean {
    switch (e.k) {
      case 'or': return this.logical(e.l, cur) || this.logical(e.r, cur);
      case 'and': return this.logical(e.l, cur) && this.logical(e.r, cur);
      case 'not': return !this.logical(e.e, cur);
      case 'exists': return this.nodesOf(e.q, cur).length > 0;
      case 'fnLogical': return this.fn(e.fn, cur) === true;
      case 'cmp': return this.compare(e.op, this.operand(e.l, cur), this.operand(e.r, cur));
    }
  }
  operand(o: Operand, cur: Node): Val {
    if (o.k === 'lit') return o.v;
    if (o.k === 'query') {
      const ns = this.nodesOf(o.q, cur);
      return ns.length === 1 ? ns[0]!.value : NOTHING;
    }
    return this.fn(o.fn, cur) as Val;
  }
  compare(op: string, a: Val, b: Val): boolean {
    const eq = (): boolean => (a === NOTHING || b === NOTHING ? a === NOTHING && b === NOTHING : deepEq(a as Json, b as Json));
    switch (op) {
      case '==': return eq();
      case '!=': return !eq();
      case '<': return compareLess(a, b);
      case '>': return compareLess(b, a);
      case '<=': return compareLess(a, b) || eq();
      case '>=': return compareLess(b, a) || eq();
    }
    return false;
  }
  fn(f: FnCall, cur: Node): Val | boolean {
    const argVal = (a: FnCall['args'][number]): Val => (a.k === 'lit' ? a.v : a.k === 'query' ? this.operand(a, cur) : a.k === 'fnValue' ? this.operand(a, cur) : NOTHING);
    switch (f.name) {
      case 'length': {
        const v = argVal(f.args[0]!);
        return typeof v === 'string' ? codePointLength(v) : Array.isArray(v) ? v.length : isObj(v) ? Object.keys(v).length : NOTHING;
      }
      case 'count': return this.nodesOf((f.args[0] as { q: Query }).q, cur).length;
      case 'value': {
        const ns = this.nodesOf((f.args[0] as { q: Query }).q, cur);
        return ns.length === 1 ? ns[0]!.value : NOTHING;
      }
      case 'match':
      case 'search': {
        const a = argVal(f.args[0]!);
        const p = argVal(f.args[1]!);
        if (typeof a !== 'string' || typeof p !== 'string') return false;
        const re = iregexp(p, f.name === 'match');
        return re ? re.test(a) : false;
      }
    }
    return false;
  }
}
export interface CompiledJsonPath {
  query(doc: Json): Node[];
  values(doc: Json): Json[];
}
/** クエリを解析して、何度でも使える形にする。構文・型（関数の引数と結果）の誤りは JsonPathError。 */
export const compileJsonPath = (path: string, { maxResults = 100_000, maxSteps = 5_000_000 }: JsonPathOptions = {}): CompiledJsonPath => {
  const q = new Parser(path).parseTop();
  const query = (doc: Json): Node[] => {
    const ev = new Evaluator(doc, maxResults, maxSteps);
    return ev.run(q, null, { value: doc, path: '$' });
  };
  return { query, values: (doc) => query(doc).map((n) => n.value) };
};
/** 値の一覧（文書の順）。 */
export const jsonPath = (path: string, doc: Json, options?: JsonPathOptions): Json[] => compileJsonPath(path, options).values(doc);
/** 値と正規化パスの一覧。 */
export const jsonPathNodes = (path: string, doc: Json, options?: JsonPathOptions): Node[] => compileJsonPath(path, options).query(doc);
