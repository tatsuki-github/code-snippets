// TOML（v1.0）と YAML（よく使われる範囲）の安全な読み取り。外部ライブラリなし。タグによるオブジェクト生成・コードの実行はしない。

export class ConfigParseError extends Error {
  constructor(message: string, readonly line?: number) {
    super(line === undefined ? message : `${line} 行目: ${message}`);
    this.name = 'ConfigParseError';
  }
}
export type ConfigValue = null | boolean | number | bigint | string | ConfigValue[] | { [key: string]: ConfigValue };

const defineKey = (o: Record<string, unknown>, k: string, v: unknown): void => {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); // __proto__ でもプロトタイプを書き換えない
};
const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const isPlain = (v: unknown): v is Record<string, ConfigValue> => typeof v === 'object' && v !== null && !Array.isArray(v);

// ================================================================== TOML
export interface TomlOptions {
  /** 入れ子の深さの上限（既定 64）。 */
  maxDepth?: number;
  /** 文書の大きさの上限（文字数、既定 10MB）。 */
  maxLength?: number;
}
/** 日時（offset date-time・local date-time・local date・local time）は、書かれた文字列のまま返す。整数は安全な範囲を超えたら bigint。 */
export const parseToml = (text: string, { maxDepth = 64, maxLength = 10_000_000 }: TomlOptions = {}): Record<string, ConfigValue> => {
  if (text.length > maxLength) throw new ConfigParseError(`文書が大きすぎます（${text.length} 文字 > ${maxLength}）`);
  return new TomlParser(text.replace(/^\uFEFF/, ''), maxDepth).parse();
};

type Tbl = Record<string, ConfigValue>;
class TomlParser {
  private i = 0;
  private line = 1;
  /** 状態: 暗黙に作られた表・ドット付きキーで作られた表・インライン表・配列（表の配列でなく静的な）を区別する。 */
  private implicit = new WeakSet<object>();
  private dotted = new WeakSet<object>();
  private inline = new WeakSet<object>();
  private staticArrays = new WeakSet<object>();
  private defined = new WeakSet<object>(); // [header] で明示的に定義された表
  constructor(private readonly s: string, private readonly maxDepth: number) {}
  private err(msg: string): never {
    throw new ConfigParseError(msg, this.line);
  }
  private peek(o = 0): string {
    return this.s[this.i + o] ?? '';
  }
  private eof(): boolean {
    return this.i >= this.s.length;
  }
  private checkChar(c: string): void {
    const code = c.charCodeAt(0);
    if ((code < 0x20 && c !== '\t') || code === 0x7f) this.err(`使えない制御文字です (U+${code.toString(16).padStart(4, '0')})`);
  }
  private skipWs(): void {
    while (this.peek() === ' ' || this.peek() === '\t') this.i++;
  }
  private skipComment(): void {
    if (this.peek() === '#') {
      while (!this.eof() && this.peek() !== '\n' && !(this.peek() === '\r' && this.peek(1) === '\n')) {
        this.checkChar(this.peek());
        this.i++;
      }
    }
  }
  private newline(): boolean {
    if (this.peek() === '\n') {
      this.i++;
      this.line++;
      return true;
    }
    if (this.peek() === '\r' && this.peek(1) === '\n') {
      this.i += 2;
      this.line++;
      return true;
    }
    return false;
  }
  private endOfStatement(): void {
    this.skipWs();
    this.skipComment();
    if (!this.eof() && !this.newline()) this.err('行の途中に余計な文字があります');
  }
  parse(): Tbl {
    const root: Tbl = {};
    let cur: Tbl = root;
    for (;;) {
      this.skipWs();
      this.skipComment();
      if (this.eof()) break;
      if (this.newline()) continue;
      if (this.peek() === '[') {
        const isArr = this.peek(1) === '[';
        this.i += isArr ? 2 : 1;
        this.skipWs();
        const path = this.keyPath();
        this.skipWs();
        if (isArr ? !(this.peek() === ']' && this.peek(1) === ']') : this.peek() !== ']') this.err('表の見出しが閉じられていません');
        this.i += isArr ? 2 : 1;
        cur = this.openTable(root, path, isArr);
        this.endOfStatement();
      } else {
        this.keyValue(cur);
        this.endOfStatement();
      }
    }
    return root;
  }
  // ---- キー
  private keyPath(): string[] {
    const path = [this.key()];
    for (;;) {
      this.skipWs();
      if (this.peek() !== '.') return path;
      this.i++;
      this.skipWs();
      path.push(this.key());
    }
  }
  private key(): string {
    const c = this.peek();
    if (c === '"') return this.basicString(false);
    if (c === "'") return this.literalString(false);
    const m = /^[A-Za-z0-9_-]+/.exec(this.s.slice(this.i, this.i + 256));
    if (!m) this.err(`キーが正しくありません: ${JSON.stringify(this.s.slice(this.i, this.i + 10))}`);
    this.i += m![0].length;
    return m![0];
  }
  // ---- 表
  private openTable(root: Tbl, path: string[], isArr: boolean): Tbl {
    let cur: Tbl = root;
    path.slice(0, -1).forEach((k) => {
      if (!hasOwn(cur, k)) {
        const t: Tbl = {};
        this.implicit.add(t);
        defineKey(cur, k, t);
        cur = t;
        return;
      }
      const v = cur[k]!;
      if (Array.isArray(v)) {
        if (this.staticArrays.has(v) || !v.length) this.err(`配列の中の表は拡張できません: ${k}`);
        cur = v[v.length - 1] as Tbl;
      } else if (isPlain(v) && !this.inline.has(v)) {
        cur = v;
        if (this.dotted.has(v)) this.err(`ドット付きキーで作った表は拡張できません: ${k}`);
      } else this.err(`すでに値として定義されています: ${k}`);
    });
    const last = path[path.length - 1]!;
    if (isArr) {
      if (!hasOwn(cur, last)) {
        const arr: ConfigValue[] = [];
        defineKey(cur, last, arr);
      }
      const arr = cur[last]!;
      if (!Array.isArray(arr) || this.staticArrays.has(arr)) this.err(`表の配列にできません: ${last}`);
      const t: Tbl = {};
      (arr as ConfigValue[]).push(t);
      return t;
    }
    if (hasOwn(cur, last)) {
      const v = cur[last]!;
      if (isPlain(v) && this.implicit.has(v) && !this.defined.has(v)) {
        this.implicit.delete(v);
        this.defined.add(v);
        return v;
      }
      this.err(`すでに定義されています: ${path.join('.')}`);
    }
    const t: Tbl = {};
    this.defined.add(t);
    defineKey(cur, last, t);
    return t;
  }
  private keyValue(table: Tbl, depth = 0): void {
    const path = this.keyPath();
    this.skipWs();
    if (this.peek() !== '=') this.err('= がありません');
    this.i++;
    this.skipWs();
    let cur = table;
    path.slice(0, -1).forEach((k) => {
      if (!hasOwn(cur, k)) {
        const t: Tbl = {};
        this.dotted.add(t);
        defineKey(cur, k, t);
        cur = t;
        return;
      }
      const v = cur[k]!;
      // ドット付きキーで途中を通れるのは、同じ方法（ドット付きキー）で作られた表だけ
      if (!isPlain(v) || this.inline.has(v) || !this.dotted.has(v)) this.err(`すでに定義されています: ${k}`);
      cur = v as Tbl;
    });
    const last = path[path.length - 1]!;
    if (hasOwn(cur, last)) this.err(`キーが重複しています: ${path.join('.')}`);
    defineKey(cur, last, this.value(depth + 1));
  }
  // ---- 値
  private value(depth: number): ConfigValue {
    if (depth > this.maxDepth) this.err('入れ子が深すぎます');
    const c = this.peek();
    if (c === '"') return this.peek(1) === '"' && this.peek(2) === '"' ? this.multiBasic() : this.basicString(true);
    if (c === "'") return this.peek(1) === "'" && this.peek(2) === "'" ? this.multiLiteral() : this.literalString(true);
    if (c === '[') return this.array(depth);
    if (c === '{') return this.inlineTable(depth);
    const m = /^[^\s,\]}#]+/.exec(this.s.slice(this.i, this.i + 4096));
    if (!m) this.err('値がありません');
    return this.scalar(m![0]);
  }
  private scalar(tok: string): ConfigValue {
    this.i += tok.length;
    if (tok === 'true') return true;
    if (tok === 'false') return false;
    if (/^[+-]?(inf|nan)$/.test(tok)) return tok.endsWith('nan') ? NaN : tok[0] === '-' ? -Infinity : Infinity;
    // 日時（時刻に空白区切りが許されるので、必要なら続きを読む）
    let dt = tok;
    if (/^\d{4}-\d{2}-\d{2}$/.test(tok) && /^[ ]\d{2}:\d{2}/.test(this.s.slice(this.i, this.i + 6))) {
      const rest = /^ [^\s,\]}#]+/.exec(this.s.slice(this.i))![0];
      dt = tok + rest;
      this.i += rest.length;
    }
    if (this.isDateTime(dt)) return dt;
    let m = /^[+-]?(0|[1-9](_?\d)*)$/.exec(tok);
    if (m) return this.int(tok.replace(/_/g, ''));
    m = /^0x[0-9A-Fa-f](_?[0-9A-Fa-f])*$/.exec(tok) ?? /^0o[0-7](_?[0-7])*$/.exec(tok) ?? /^0b[01](_?[01])*$/.exec(tok);
    if (m) return this.int(tok.replace(/_/g, ''));
    if (/^[+-]?(0|[1-9](_?\d)*)(\.\d(_?\d)*)?([eE][+-]?\d(_?\d)*)?$/.test(tok) && /[.eE]/.test(tok)) return Number(tok.replace(/_/g, ''));
    this.err(`値を解釈できません: ${JSON.stringify(tok)}`);
  }
  private int(t: string): number | bigint {
    const neg = t.startsWith('-');
    const body = t.replace(/^[+-]/, '');
    if (/^0[xob]/.test(body) && /^[+-]/.test(t)) this.err('16・8・2 進数に符号は付けられません');
    const big = BigInt(body);
    const v = neg ? -big : big;
    if (v > 9223372036854775807n || v < -9223372036854775808n) this.err('整数が 64 ビットの範囲を超えています');
    return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
  }
  private isDateTime(t: string): boolean {
    const date = '(\\d{4})-(\\d{2})-(\\d{2})';
    const time = '(\\d{2}):(\\d{2}):(\\d{2})(\\.\\d+)?';
    const dm = new RegExp(`^${date}$`).exec(t) ?? new RegExp(`^${date}[Tt ]${time}(Z|z|[+-]\\d{2}:\\d{2})?$`).exec(t);
    const tm = new RegExp(`^${time}$`).exec(t);
    if (tm) return +tm[1]! <= 23 && +tm[2]! <= 59 && +tm[3]! <= 60;
    if (!dm) return false;
    const [y, mo, d] = [+dm[1]!, +dm[2]!, +dm[3]!];
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return false;
    if (dm[4] !== undefined) {
      if (+dm[4] > 23 || +dm[5]! > 59 || +dm[6]! > 60) return false;
      const off = /([+-])(\d{2}):(\d{2})$/.exec(t);
      if (off && (+off[2]! > 23 || +off[3]! > 59)) return false;
    }
    return true;
  }
  private escape(multi: boolean): string {
    const c = this.peek();
    this.i++;
    const simple: Record<string, string> = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\' };
    if (hasOwn(simple, c)) return simple[c]!;
    if (c === 'u' || c === 'U') {
      const n = c === 'u' ? 4 : 8;
      const hex = this.s.slice(this.i, this.i + n);
      if (!new RegExp(`^[0-9A-Fa-f]{${n}}$`).test(hex)) this.err('\\u の後ろは 16 進数です');
      const cp = parseInt(hex, 16);
      if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) this.err('正しくない文字コードです');
      this.i += n;
      return String.fromCodePoint(cp);
    }
    if (multi && (c === ' ' || c === '\t' || c === '\n' || c === '\r')) {
      // 行末の \ : 次の空白以外までの空白と改行を取り除く
      this.i--;
      const m = /^[ \t]*(\r?\n)/.exec(this.s.slice(this.i, this.i + 65536));
      if (!m) this.err('\\ のあとは改行だけ許されます');
      let j = this.i;
      while (/[ \t\r\n]/.test(this.s[j] ?? '')) {
        if (this.s[j] === '\n') this.line++;
        j++;
      }
      this.i = j;
      return '';
    }
    return this.err(`使えないエスケープです: \\${c}`);
  }
  private basicString(_value: boolean): string {
    this.i++;
    let out = '';
    for (;;) {
      if (this.eof() || this.peek() === '\n' || (this.peek() === '\r' && this.peek(1) === '\n')) this.err('文字列が閉じられていません');
      const c = this.peek();
      if (c === '"') {
        this.i++;
        return out;
      }
      this.checkChar(c);
      if (c === '\\') {
        this.i++;
        out += this.escape(false);
      } else {
        const cp = this.s.codePointAt(this.i)!;
        out += String.fromCodePoint(cp);
        this.i += cp > 0xffff ? 2 : 1;
      }
    }
  }
  private literalString(_value: boolean): string {
    this.i++;
    const start = this.i;
    while (!this.eof() && this.peek() !== "'" && this.peek() !== '\n' && !(this.peek() === '\r' && this.peek(1) === '\n')) {
      this.checkChar(this.peek());
      this.i++;
    }
    if (this.peek() !== "'") this.err('文字列が閉じられていません');
    const v = this.s.slice(start, this.i);
    this.i++;
    return v;
  }
  private multiBasic(): string {
    this.i += 3;
    if (this.peek() === '\n') {
      this.i++;
      this.line++;
    } else if (this.peek() === '\r' && this.peek(1) === '\n') {
      this.i += 2;
      this.line++;
    }
    let out = '';
    for (;;) {
      if (this.eof()) this.err('文字列が閉じられていません');
      if (this.peek() === '"' && this.peek(1) === '"' && this.peek(2) === '"') {
        let n = 3;
        while (this.peek(n) === '"') n++;
        if (n > 5) this.err('引用符が多すぎます');
        out += '"'.repeat(n - 3);
        this.i += n;
        return out;
      }
      const c = this.peek();
      if (c === '\r' && this.peek(1) === '\n') {
        out += '\n';
        this.i += 2;
        this.line++;
        continue;
      }
      if (c === '\n') this.line++;
      else this.checkChar(c);
      if (c === '\\') {
        this.i++;
        out += this.escape(true);
      } else {
        const cp = this.s.codePointAt(this.i)!;
        out += String.fromCodePoint(cp);
        this.i += cp > 0xffff ? 2 : 1;
      }
    }
  }
  private multiLiteral(): string {
    this.i += 3;
    if (this.peek() === '\n') {
      this.i++;
      this.line++;
    } else if (this.peek() === '\r' && this.peek(1) === '\n') {
      this.i += 2;
      this.line++;
    }
    let out = '';
    for (;;) {
      if (this.eof()) this.err('文字列が閉じられていません');
      if (this.peek() === "'" && this.peek(1) === "'" && this.peek(2) === "'") {
        let n = 3;
        while (this.peek(n) === "'") n++;
        if (n > 5) this.err('引用符が多すぎます');
        out += "'".repeat(n - 3);
        this.i += n;
        return out;
      }
      const c = this.peek();
      if (c === '\r' && this.peek(1) === '\n') {
        out += '\n';
        this.i += 2;
        this.line++;
        continue;
      }
      if (c === '\n') this.line++;
      else this.checkChar(c);
      out += c;
      this.i++;
    }
  }
  private skipArrayWs(): void {
    for (;;) {
      this.skipWs();
      if (this.peek() === '#') this.skipComment();
      if (!this.newline()) return;
    }
  }
  private array(depth: number): ConfigValue[] {
    this.i++;
    const arr: ConfigValue[] = [];
    this.staticArrays.add(arr);
    for (;;) {
      this.skipArrayWs();
      if (this.peek() === ']') {
        this.i++;
        return arr;
      }
      arr.push(this.value(depth + 1));
      this.skipArrayWs();
      if (this.peek() === ',') this.i++;
      else if (this.peek() !== ']') this.err('配列の , か ] がありません');
    }
  }
  private inlineTable(depth: number): Tbl {
    this.i++;
    const t: Tbl = {};
    this.inline.add(t);
    this.skipWs();
    if (this.peek() === '}') {
      this.i++;
      return t;
    }
    for (;;) {
      this.skipWs();
      this.keyValue(t, depth);
      this.skipWs();
      if (this.peek() === ',') {
        this.i++;
        this.skipWs();
        if (this.peek() === '}') this.err('インライン表の最後に , は置けません');
      } else if (this.peek() === '}') {
        this.i++;
        return t;
      } else this.err('インライン表の , か } がありません');
    }
  }
}

// ================================================================== YAML
export interface YamlOptions {
  /** エイリアス（*名前）で増えてよい値の数の上限（既定 100000）。YAML 爆弾（Billion Laughs）の対策。 */
  maxNodes?: number;
  /** 入れ子の深さの上限（既定 64）。 */
  maxDepth?: number;
  /** 文書の大きさの上限（文字数、既定 10MB）。 */
  maxLength?: number;
  /** 同じキーの重複をエラーにする（既定 true）。 */
  uniqueKeys?: boolean;
}
/**
 * YAML 1.2（コアスキーマ）の、設定ファイルでよく使う範囲を読む: ブロック・フロー形式のマップと配列、plain / 'single' / "double" の文字列（複数行の折り返し）、
 * ブロックスカラー（| > と |- |+ とインデント指示）、コメント、アンカー（&）とエイリアス（*）とマージキー（<<）、複数文書。
 * 読めないもの（タグ !!python/... による型の生成・複雑なキー ?・タブのインデント）は、実行せずにエラーにする。
 */
export const parseYaml = (text: string, options: YamlOptions = {}): ConfigValue => {
  const docs = parseYamlAll(text, options);
  if (docs.length > 1) throw new ConfigParseError('複数の文書が含まれています（parseYamlAll を使ってください）');
  return docs.length ? docs[0]! : null;
};
export const parseYamlAll = (text: string, { maxNodes = 100_000, maxDepth = 64, maxLength = 10_000_000, uniqueKeys = true }: YamlOptions = {}): ConfigValue[] => {
  if (text.length > maxLength) throw new ConfigParseError(`文書が大きすぎます（${text.length} 文字 > ${maxLength}）`);
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const docs: string[][] = [];
  let cur: string[] = [];
  let started = false; // --- で始まった文書は、中身が空でも 1 つの文書（null）
  const hasContent = () => cur.some((l) => l.trim() !== '' && !l.trim().startsWith('#'));
  const flush = () => {
    if (started || hasContent()) docs.push(cur);
    cur = [];
    started = false;
  };
  for (const l of lines) {
    if (/^---(\s|$)/.test(l)) {
      flush();
      started = true;
      const rest = l.slice(3).replace(/^\s+/, '');
      if (rest !== '' && !rest.startsWith('#')) cur.push(rest);
    } else if (/^\.\.\.(\s|$)/.test(l)) flush();
    else if (/^%/.test(l) && !started && cur.length === 0) continue; // %YAML などのディレクティブは無視
    else cur.push(l);
  }
  flush();
  const noFinalNewline = text.length > 0 && !/[\r\n]$/.test(text);
  return docs.map((chunk, i) => {
    const parser = new YamlParser(chunk, { maxNodes, maxDepth, uniqueKeys });
    parser.noFinalNewline = noFinalNewline && i === docs.length - 1;
    return parser.document();
  });
};

interface Ln {
  indent: number;
  text: string;
  no: number;
}
class YamlParser {
  private pos = 0;
  private lines: string[];
  private anchors = new Map<string, ConfigValue>();
  private forceStr = false;
  /** 文書全体が改行なしで終わっている（最後のブロックスカラーに末尾の改行を足さない）。 */
  noFinalNewline = false;
  private nodes = 0;
  /** ブロック・フローの解析中に、現在読んでいる行を差し替えて続きを読むための位置（フローが複数行にまたがるため）。 */
  constructor(lines: string[], private readonly o: { maxNodes: number; maxDepth: number; uniqueKeys: boolean }) {
    this.lines = lines;
  }
  private err(msg: string, no?: number): never {
    throw new ConfigParseError(msg, (no ?? this.pos) + 1);
  }
  private bump(n = 1): void {
    this.nodes += n;
    if (this.nodes > this.o.maxNodes) this.err('値の数が上限を超えました（YAML 爆弾の疑い）');
  }
  // ---- 行の読み取り
  private stripComment(s: string): string {
    // 引用符は値の先頭でだけ開く（a"b" や it's の引用符は文字そのもの）。# は行頭か空白の直後からがコメント
    let q = '';
    let start = true;
    for (let i = 0; i < s.length; i++) {
      const c = s[i]!;
      if (q) {
        if (q === '"' && c === '\\') i++;
        else if (c === q) {
          if (q === "'" && s[i + 1] === "'") i++;
          else {
            q = '';
            start = false;
          }
        }
        continue;
      }
      if (start && (c === '"' || c === "'")) q = c;
      else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]!))) return s.slice(0, i).trimEnd();
      else if (/\s/.test(c)) continue;
      else if (c === '[' || c === '{' || c === ',') start = true;
      else if ((c === ':' || c === '-' || c === '?') && (i + 1 === s.length || /\s/.test(s[i + 1]!))) start = true;
      else start = false;
    }
    return s.trimEnd();
  }
  /** 次の意味のある行（空行・コメント行を飛ばす）。消費はしない。 */
  private next(): Ln | null {
    while (this.pos < this.lines.length) {
      const raw = this.lines[this.pos]!;
      const m = /^( *)(.*)$/.exec(raw)!;
      if (m[2]!.startsWith('\t') && m[2]!.trim() !== '' && !m[2]!.trim().startsWith('#')) this.err('インデントにタブは使えません');
      const t = this.stripComment(m[2]!);
      if (t === '') {
        this.pos++;
        continue;
      }
      return { indent: m[1]!.length, text: t, no: this.pos };
    }
    return null;
  }
  document(): ConfigValue {
    const first = this.next();
    if (!first) return null;
    const v = this.node(first.indent, 0);
    const rest = this.next();
    if (rest) this.err(`解釈できない行があります: ${JSON.stringify(rest.text.slice(0, 30))}`, rest.no);
    return v;
  }
  // ---- ノード
  private node(minIndent: number, depth: number): ConfigValue {
    if (depth > this.o.maxDepth) this.err('入れ子が深すぎます');
    const l = this.next();
    if (!l || l.indent < minIndent) return null;
    const { props, rest } = this.props(l.text);
    if (props.tag && props.tag !== '!!str' && props.tag !== '!' ) this.err(`タグは使えません: ${props.tag}`, l.no);
    let value: ConfigValue;
    if (props.tag === '!!str' && rest !== '' && !/^[-?]\s/.test(rest) && !this.isKeyLine(rest)) {
      this.lines[this.pos] = ' '.repeat(l.indent) + rest;
      this.forceStr = true;
      try {
        value = this.inlineValue(l.indent - 1, depth, false);
      } finally {
        this.forceStr = false;
      }
    } else if (rest === '' && (props.anchor || props.tag)) {
      // アンカー・タグだけの行: 中身は次の行
      this.pos++;
      value = this.node(l.indent + 1, depth + 1);
    } else if (/^-(\s|$)/.test(rest)) {
      if (props.anchor || props.tag) this.lines[this.pos] = ' '.repeat(l.indent + l.text.length - rest.length) + rest;
      value = this.sequence(props.anchor || props.tag ? l.indent + l.text.length - rest.length : l.indent, depth);
    } else if (this.isKeyLine(rest)) {
      if (props.anchor || props.tag) this.lines[this.pos] = ' '.repeat(l.indent + l.text.length - rest.length) + rest;
      value = this.mapping(props.anchor || props.tag ? l.indent + l.text.length - rest.length : l.indent, depth);
      if (props.anchor) {
        this.anchors.set(props.anchor, value);
        return value;
      }
    } else {
      this.lines[this.pos] = ' '.repeat(l.indent) + rest;
      value = this.inlineValue(l.indent - 1, depth, false);
    }
    if (props.anchor) this.anchors.set(props.anchor, value);
    return value;
  }
  private props(text: string): { props: { anchor?: string; tag?: string }; rest: string } {
    const props: { anchor?: string; tag?: string } = {};
    let rest = text;
    for (;;) {
      const m = /^([&!])(\S*)\s*/.exec(rest);
      if (!m) break;
      if (m[1] === '&') {
        if (!m[2]) this.err('アンカー名がありません');
        if (m[2].endsWith(':')) this.err(`アンカー名の最後に : は置けません: &${m[2]}`);
        props.anchor = m[2];
      } else props.tag = '!' + m[2];
      rest = rest.slice(m[0].length);
    }
    return { props, rest };
  }
  private isKeyLine(t: string): boolean {
    return this.splitKey(t) !== null;
  }
  /** 「キー: 値」の行を、キーと値に分ける。キーでなければ null。 */
  private splitKey(t: string): { key: string; rest: string } | null {
    if (t.startsWith('? ') || t === '?') this.err('複雑なキー（?）は使えません');
    let i = 0;
    let key: string;
    if (t[0] === '"' || t[0] === "'") {
      const end = this.quotedEnd(t, 0);
      if (end < 0) return null;
      i = end + 1;
      const after = t.slice(i).replace(/^[ ]*/, '');
      if (!after.startsWith(':') || !(after.length === 1 || /\s/.test(after[1]!))) return null;
      key = this.unquote(t.slice(0, end + 1));
      i = t.length - after.length + 1;
    } else {
      if (t[0] === '[' || t[0] === '{') {
        // フローのキーは使えない（複雑なキー）。: があっても値として扱わない
        return null;
      }
      let j = 0;
      for (; j < t.length; j++) {
        if (t[j] === ':' && (j + 1 === t.length || /\s/.test(t[j + 1]!))) break;
        if (t[j] === '#' && j > 0 && /\s/.test(t[j - 1]!)) return null;
      }
      if (j >= t.length) return null;
      key = t.slice(0, j).trimEnd();
      if (key === '') return null;
      i = j + 1;
      key = this.resolveKey(key);
    }
    return { key, rest: t.slice(i).trim() };
  }
  private resolveKey(raw: string): string {
    return String(this.plainScalarToString(raw));
  }
  private plainScalarToString(raw: string): ConfigValue {
    const v = this.scalar(raw);
    return typeof v === 'object' && v !== null ? JSON.stringify(v) : v === null ? raw : v;
  }
  private quotedEnd(t: string, start: number): number {
    const q = t[start]!;
    for (let i = start + 1; i < t.length; i++) {
      if (q === '"' && t[i] === '\\') i++;
      else if (t[i] === q) {
        if (q === "'" && t[i + 1] === "'") i++;
        else return i;
      }
    }
    return -1;
  }
  private sequence(indent: number, depth: number): ConfigValue[] {
    const out: ConfigValue[] = [];
    for (;;) {
      const l = this.next();
      if (!l || l.indent !== indent || !/^-(\s|$)/.test(l.text)) {
        if (l && l.indent > indent) this.err('インデントが正しくありません', l.no);
        return out;
      }
      this.bump();
      const body = l.text.slice(1).replace(/^\s+/, '');
      const offset = l.text.length - body.length;
      if (body === '') {
        this.pos++;
        const n = this.next();
        out.push(n && n.indent > indent ? this.node(n.indent, depth + 1) : null);
      } else {
        this.lines[this.pos] = ' '.repeat(indent + offset) + body; // 「- 」の後ろを、新しい行として続きを読む
        out.push(this.node(indent + offset, depth + 1));
      }
    }
  }
  private mapping(indent: number, depth: number): { [key: string]: ConfigValue } {
    const out: Record<string, ConfigValue> = {};
    const merges: Record<string, ConfigValue>[] = [];
    for (;;) {
      const l = this.next();
      if (!l || l.indent !== indent) {
        if (l && l.indent > indent) this.err('インデントが正しくありません', l.no);
        break;
      }
      const kv = this.splitKey(l.text);
      if (!kv) {
        if (/^-(\s|$)/.test(l.text)) break; // 親の配列の続き
        this.err(`「キー: 値」の形ではありません: ${JSON.stringify(l.text.slice(0, 30))}`, l.no);
      }
      this.bump();
      const { key } = kv!;
      let { rest } = kv!;
      const no = l.no;
      let value: ConfigValue;
      const { props, rest: afterProps } = this.props(rest);
      if (props.tag && props.tag !== '!!str' && props.tag !== '!') this.err(`タグは使えません: ${props.tag}`, no);
      rest = afterProps;
      if (rest === '') {
        this.pos++;
        const n = this.next();
        if (n && (n.indent > indent || (n.indent === indent && /^-(\s|$)/.test(n.text)))) value = this.node(n.indent, depth + 1);
        else value = null;
      } else {
        this.lines[this.pos] = ' '.repeat(indent + 1) + rest; // 値を、キーより深いインデントの行として読む
        this.forceStr = props.tag === '!!str';
        try {
          value = this.inlineValue(indent, depth + 1, true);
        } finally {
          this.forceStr = false;
        }
      }
      if (props.anchor) this.anchors.set(props.anchor, value);
      if (key === '<<' && !/^["']/.test(l.text)) {
        const list = Array.isArray(value) ? value : [value];
        for (const m of list) if (isPlain(m)) merges.push(m);
          else this.err('<< には、マップかマップの配列を指定してください', no);
        continue;
      }
      if (hasOwn(out, key) && this.o.uniqueKeys) this.err(`キーが重複しています: ${key}`, no);
      defineKey(out, key, value);
    }
    for (const m of merges) for (const [k, v] of Object.entries(m)) if (!hasOwn(out, k)) { this.bump(); defineKey(out, k, structuredClone(v)); }
    return out;
  }
  // ---- 1 行の値（スカラー・フロー・ブロックスカラー・エイリアス）。parentIndent より深い続きの行を読むことがある。
  private inlineValue(parentIndent: number, depth: number, inMap: boolean): ConfigValue {
    const l = this.next()!;
    const t = l.text;
    if (t[0] === '*') {
      const name = t.slice(1).trim();
      if (!/^\S+$/.test(name) || !this.anchors.has(name)) this.err(`エイリアスが見つかりません: ${t}`, l.no);
      this.pos++;
      const v = this.anchors.get(name)!;
      this.bump(this.size(v));
      return structuredClone(v);
    }
    if (t[0] === '|' || t[0] === '>') return this.blockScalar(parentIndent, t, l.no);
    if (t[0] === '[' || t[0] === '{') return this.flowFrom(l, depth);
    if (t[0] === '"' || t[0] === "'") return this.quoted(l, parentIndent);
    return this.plainMulti(l, parentIndent, inMap);
  }
  private size(v: ConfigValue): number {
    if (Array.isArray(v)) return 1 + v.reduce<number>((a, x) => a + this.size(x), 0);
    if (isPlain(v)) return 1 + Object.values(v).reduce<number>((a, x) => a + this.size(x), 0);
    return 1;
  }
  private plainMulti(l: Ln, parentIndent: number, inMap: boolean): ConfigValue {
    const parts = [l.text];
    const hadComment = this.stripComment(this.lines[this.pos]!.trimStart()) !== this.lines[this.pos]!.trimStart().trimEnd();
    this.pos++;
    // 続きの行（親より深いインデントで、キーでも配列でもないもの）は、空白 1 つで連結（空行は改行）
    let blanks = 0;
    for (; !hadComment && this.pos < this.lines.length; this.pos++) {
      const raw = this.lines[this.pos]!;
      if (raw.trim() === '') {
        blanks++;
        continue;
      }
      const m = /^( *)(.*)$/.exec(raw)!;
      if (m[1]!.length <= parentIndent) break;
      const t = this.stripComment(m[2]!);
      if (t === '' || raw.trim().startsWith('#')) break;
      if (inMap === false && m[1]!.length <= parentIndent + 0) break;
      parts.push('\n'.repeat(blanks) + (blanks ? '' : ' ') + t);
      blanks = 0;
    }
    for (const part of parts) if (/:(\s|$)/.test(part)) this.err('ここにはマップの値を書けません（: のあとに空白があります。値は引用符で囲んでください）', l.no);
    const joined = parts.length === 1 ? parts[0]! : parts.reduce((a, b, i) => (i === 0 ? b : a + (b.startsWith('\n') ? b : b)), '').replace(/ \n/g, '\n');
    return this.scalar(joined.replace(/\n(?=[^\n])/g, (m, off: number) => (joined[off - 1] === '\n' ? '\n' : m)));
  }
  private scalar(t: string): ConfigValue {
    if (this.forceStr) return t;
    if (t === '' || t === '~' || /^(null|Null|NULL)$/.test(t)) return null;
    if (/^(true|True|TRUE)$/.test(t)) return true;
    if (/^(false|False|FALSE)$/.test(t)) return false;
    if (/^[-+]?[0-9]+$/.test(t)) return this.bigOrNumber(t);
    if (/^0o[0-7]+$/.test(t)) return this.bigOrNumber(BigInt('0o' + t.slice(2)).toString());
    if (/^0x[0-9a-fA-F]+$/.test(t)) return this.bigOrNumber(BigInt(t).toString());
    if (/^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/.test(t)) return Number(t);
    if (/^[-+]?\.(inf|Inf|INF)$/.test(t)) return t[0] === '-' ? -Infinity : Infinity;
    if (/^\.(nan|NaN|NAN)$/.test(t)) return NaN;
    if (/^(-|\?|:)(\s|$)/.test(t) && t.length > 1) this.err(`ここには「${t[0]}」で始まる値は書けません（配列の項目・複雑なキー・マップの区切りと区別できません）`);
    if (/^[@`!&*%|>,\]}]/.test(t)) this.err(`プレーンな文字列としては、この文字では始められません（引用符で囲んでください）: ${t[0]}`);
    return t;
  }
  private bigOrNumber(t: string): number | bigint {
    const n = Number(t);
    return Number.isSafeInteger(n) ? n : BigInt(t);
  }
  // ---- 引用符つきの文字列
  private unquote(s: string): string {
    if (s[0] === "'") return s.slice(1, -1).replace(/''/g, "'");
    let out = '';
    const body = s.slice(1, -1);
    for (let i = 0; i < body.length; i++) {
      const c = body[i]!;
      if (c !== '\\') {
        out += c;
        continue;
      }
      const e = body[++i];
      const simple: Record<string, string> = { '0': '\0', a: '\x07', b: '\b', t: '\t', '\t': '\t', n: '\n', v: '\v', f: '\f', r: '\r', e: '\x1b', ' ': ' ', '"': '"', '/': '/', '\\': '\\', N: '\u0085', _: ' ', L: ' ', P: ' ' };
      if (e !== undefined && hasOwn(simple, e)) out += simple[e];
      else if (e === 'x' || e === 'u' || e === 'U') {
        const n = e === 'x' ? 2 : e === 'u' ? 4 : 8;
        const hex = body.slice(i + 1, i + 1 + n);
        if (!new RegExp(`^[0-9A-Fa-f]{${n}}$`).test(hex)) this.err(`\\${e} の後ろが 16 進数ではありません`);
        const cp = parseInt(hex, 16);
        if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) this.err('正しくない文字コードです');
        out += String.fromCodePoint(cp);
        i += n;
      } else this.err(`使えないエスケープです: \\${e ?? ''}`);
    }
    return out;
  }
  private quoted(l: Ln, parentIndent: number): ConfigValue {
    // 複数行にまたがる場合は、閉じ引用符まで行をつなげる（改行は空白に、空行は改行に折りたたむ）
    let text = l.text;
    const q = text[0]!;
    let end = this.quotedEnd(text, 0);
    let consumed = 1;
    let guard = 0;
    while (end < 0) {
      const raw = this.lines[this.pos + consumed];
      if (raw === undefined) this.err('引用符が閉じられていません', l.no);
      if (++guard > 100_000) this.err('引用符が閉じられていません', l.no);
      const m = /^( *)(.*)$/.exec(raw!)!;
      if (m[2]!.trim() !== '' && m[1]!.length <= parentIndent) this.err('複数行の文字列の続きのインデントが浅すぎます', this.pos + consumed);
      text = text + '\u0001' + m[2]!.trim(); // \u0001: 元の改行の位置
      consumed++;
      end = this.quotedEnd(text, 0);
    }
    const inner = text.slice(0, end + 1);
    const after = this.stripComment(text.slice(end + 1)).trim();
    if (after !== '') this.err(`引用符のあとに余計な文字があります: ${JSON.stringify(after.slice(0, 20))}`, l.no);
    this.pos += consumed;
    let folded = inner.replace(/\u0001+/g, (m) => (m.length === 1 ? ' ' : '\n'.repeat(m.length - 1)));
    if (q === '"') folded = folded.replace(/\\ ?\u0001/g, ''); // 行末の \ は折りたたまない
    return this.unquote(q === '"' ? folded : folded);
  }
  // ---- ブロックスカラー
  private blockScalar(parentIndent: number, header: string, no: number): string {
    const m = /^([|>])(?:([-+])([1-9])?|([1-9])([-+])?)?$/.exec(header); // 改行の扱い（- +）とインデント（1〜9）は、それぞれ 1 つまで
    if (!m) this.err(`ブロックスカラーの指示が正しくありません: ${header}`, no);
    const style = m![1]!;
    const chomp = (m![2] ?? m![5] ?? '') as '' | '-' | '+';
    const indentDigit = m![3] ?? m![4] ?? '';
    this.pos++;
    const raw: string[] = [];
    let blockIndent = indentDigit ? Math.max(parentIndent, 0) + Number(indentDigit) : -1;
    if (indentDigit && parentIndent < 0) blockIndent = Number(indentDigit);
    for (; this.pos < this.lines.length; this.pos++) {
      const line = this.lines[this.pos]!;
      if (line.trim() === '') {
        raw.push(line.length > Math.max(blockIndent, 0) && blockIndent >= 0 ? line.slice(blockIndent) : '');
        continue;
      }
      const ind = /^ */.exec(line)![0].length;
      if (blockIndent < 0) {
        if (ind <= parentIndent) break;
        blockIndent = ind;
      }
      if (ind < blockIndent) break;
      raw.push(line.slice(blockIndent));
    }
    // 末尾の空行は、内容ではなく chomping の対象
    let trailing = 0;
    while (raw.length && raw[raw.length - 1]!.trim() === '' && raw[raw.length - 1]!.length === 0) {
      raw.pop();
      trailing++;
    }
    // 巻き戻し: 空行で終わるブロックは、次の行が現れるまでの空行を消費しているので、位置は最後の内容の次へ
    let body: string;
    if (style === '|') body = raw.join('\n');
    else {
      body = '';
      let prevText: string | null = null;
      let blanks = 0;
      const more = (s: string) => /^[ \t]/.test(s);
      let first = true;
      for (const ln of raw) {
        if (ln === '') {
          blanks++;
          continue;
        }
        if (first) body += '\n'.repeat(blanks);
        else if (blanks > 0) body += '\n'.repeat(blanks) + (more(prevText!) || more(ln) ? '\n' : '');
        else body += more(prevText!) || more(ln) ? '\n' : ' ';
        body += ln;
        prevText = ln;
        blanks = 0;
        first = false;
      }
      if (blanks) body += '\n'.repeat(blanks);
    }
    const atEnd = this.noFinalNewline && this.pos >= this.lines.length;
    const hasContent = raw.some((x) => x !== '');
    if (!hasContent) return chomp === '+' ? '\n'.repeat(trailing + raw.length) : '';
    if (chomp === '-') return body.replace(/\n+$/, '');
    if (chomp === '+') return body.replace(/\n+$/, '') + '\n'.repeat(atEnd ? trailing : 1 + trailing);
    return body.replace(/\n+$/, '') + (atEnd ? '' : '\n');
  }
  // ---- フロー形式（[ ] { }）
  private flowFrom(l: Ln, depth: number): ConfigValue {
    // 閉じ括弧までの行をつなげる
    let text = l.text;
    let consumed = 1;
    const balanced = (s: string): boolean => {
      let d = 0;
      let q = '';
      let start = true;
      for (let i = 0; i < s.length; i++) {
        const c = s[i]!;
        if (q) {
          if (q === '"' && c === '\\') i++;
          else if (c === q) {
            if (q === "'" && s[i + 1] === "'") i++;
            else {
              q = '';
              start = false;
            }
          }
          continue;
        }
        if (start && (c === '"' || c === "'")) q = c; // 引用符は値の先頭だけ（it's の ' は引用符ではない）
        else if (/[\s\u0001]/.test(c)) continue;
        else if (c === '[' || c === '{') {
          d++;
          start = true;
        } else if (c === ']' || c === '}') {
          d--;
          start = false;
        } else if (c === ',') start = true;
        else if (c === ':' && (i + 1 === s.length || /[\s\u0001,\]}]/.test(s[i + 1]!))) start = true;
        else start = false;
      }
      return d <= 0 && !q;
    };
    while (!balanced(text)) {
      const raw = this.lines[this.pos + consumed];
      if (raw === undefined) this.err('括弧が閉じられていません', l.no);
      const t = this.stripComment(raw!.trim());
      text += '\u0001' + t; // \u0001: 元の改行の位置（引用符の中では折りたたむ）
      consumed++;
    }
    this.pos += consumed;
    const f = new FlowReader(text, (s) => this.scalar(s), (s) => this.unquote(s), (m) => this.err(m, l.no), this.o.maxDepth, (n) => this.bump(n), this.anchors, (v) => this.size(v));
    // ブロック形式の中のフロー形式も、外側の深さから数える（[[[...]]] を入れ子のマップの奥に置いて上限を超えさせない）
    return f.parseTop(depth);
  }
}

/** 引用符つき文字列の中の改行（\u0001 の連なり）を折りたたむ: 改行 1 つは空白、空行はその分の改行。"..." の行末の \ は、改行を取り除く。 */
const foldQuoted = (tok: string): string => {
  const dq = tok[0] === '"';
  let out = '';
  for (let i = 0; i < tok.length; i++) {
    const c = tok[i]!;
    if (c === '\\' && dq) {
      if (tok[i + 1] === '\u0001') {
        let n = 0;
        while (tok[i + 1] === '\u0001') {
          n++;
          i++;
        }
        out += '\n'.repeat(n - 1); // 行末の \ : 最初の改行は取り除き、空行は残す
      } else {
        out += c + (tok[i + 1] ?? '');
        i++;
      }
    } else if (c === '\u0001') {
      let n = 1;
      while (tok[i + 1] === '\u0001') {
        n++;
        i++;
      }
      out += n === 1 ? ' ' : '\n'.repeat(n - 1);
    } else out += c;
  }
  return out;
};

class FlowReader {
  private i = 0;
  constructor(
    private readonly s: string,
    private readonly scalar: (s: string) => ConfigValue,
    private readonly unquote: (s: string) => string,
    private readonly err: (m: string) => never,
    private readonly maxDepth: number,
    private readonly bump: (n: number) => void,
    private readonly anchors: Map<string, ConfigValue>,
    private readonly size: (v: ConfigValue) => number,
  ) {}
  parseTop(depth: number): ConfigValue {
    this.ws();
    const v = this.value(depth);
    this.ws();
    if (this.i < this.s.length) this.err(`フローのあとに余計な文字があります: ${JSON.stringify(this.s.slice(this.i, this.i + 20))}`);
    return v;
  }
  private ws(): void {
    while (/[\s\u0001]/.test(this.s[this.i] ?? '')) this.i++;
  }
  private value(depth: number): ConfigValue {
    if (depth > this.maxDepth) this.err('入れ子が深すぎます');
    this.bump(1);
    const c = this.s[this.i];
    if (c === '[') {
      this.i++;
      const arr: ConfigValue[] = [];
      for (;;) {
        this.ws();
        if (this.s[this.i] === ']') {
          this.i++;
          return arr;
        }
        const item = this.entry(depth);
        arr.push(item);
        this.ws();
        if (this.s[this.i] === ',') this.i++;
        else if (this.s[this.i] !== ']') this.err('配列の , か ] がありません');
      }
    }
    if (c === '{') {
      this.i++;
      const o: Record<string, ConfigValue> = {};
      for (;;) {
        this.ws();
        if (this.s[this.i] === '}') {
          this.i++;
          return o;
        }
        const k = this.key();
        this.ws();
        let v: ConfigValue = null;
        if (this.s[this.i] === ':') {
          this.i++;
          this.ws();
          if (this.s[this.i] !== ',' && this.s[this.i] !== '}') v = this.value(depth + 1);
        }
        if (hasOwn(o, k)) this.err(`キーが重複しています: ${k}`);
        defineKey(o, k, v);
        this.ws();
        if (this.s[this.i] === ',') this.i++;
        else if (this.s[this.i] !== '}') this.err('マップの , か } がありません');
      }
    }
    if (c === '"' || c === "'") return this.unquote(this.quotedToken());
    if (c === '*') {
      const m = /^\*[^\s,\]}]+/.exec(this.s.slice(this.i))!;
      this.i += m[0].length;
      const name = m[0].slice(1);
      if (!this.anchors.has(name)) this.err(`エイリアスが見つかりません: ${m[0]}`);
      this.bump(this.size(this.anchors.get(name)!));
      return structuredClone(this.anchors.get(name)!);
    }
    return this.plain();
  }
  /** 配列の要素: 「key: value」は 1 要素のマップ。 */
  private entry(depth: number): ConfigValue {
    const save = this.i;
    const c = this.s[this.i];
    if (c !== '[' && c !== '{') {
      const k = this.tryKey();
      if (k !== null) {
        this.ws();
        let v: ConfigValue = null;
        if (this.s[this.i] !== ',' && this.s[this.i] !== ']') v = this.value(depth + 1);
        const o: Record<string, ConfigValue> = {};
        defineKey(o, k, v);
        return o;
      }
      this.i = save;
    }
    return this.value(depth + 1);
  }
  private tryKey(): string | null {
    const save = this.i;
    const c = this.s[this.i];
    let k: string;
    if (c === '"' || c === "'") k = this.unquote(this.quotedToken());
    else {
      const m = /^[^\s,\[\]{}][^,\[\]{}]*?(?=:([\s\u0001]|,|\]|\}|$))/.exec(this.s.slice(this.i));
      if (!m) {
        this.i = save;
        return null;
      }
      this.i += m[0].length;
      k = String(this.scalarKey(m[0].replace(/\u0001+/g, ' ').trim()));
    }
    this.ws();
    if (this.s[this.i] !== ':') {
      this.i = save;
      return null;
    }
    this.i++;
    return k;
  }
  private key(): string {
    const c = this.s[this.i];
    if (c === '"' || c === "'") return this.unquote(this.quotedToken());
    const m = /^[^\s,\[\]{}][^,\[\]{}]*?(?=(:([\s\u0001]|,|\]|\}|$))|,|\}|$)/.exec(this.s.slice(this.i));
    if (!m) this.err('キーがありません');
    this.i += m![0].length;
    return String(this.scalarKey(m![0].replace(/\u0001+/g, ' ').trim()));
  }
  private scalarKey(raw: string): ConfigValue {
    const v = this.scalar(raw);
    return v === null ? raw : v;
  }
  private quotedToken(): string {
    const q = this.s[this.i]!;
    let j = this.i + 1;
    for (; j < this.s.length; j++) {
      if (q === '"' && this.s[j] === '\\') j++;
      else if (this.s[j] === q) {
        if (q === "'" && this.s[j + 1] === "'") j++;
        else break;
      }
    }
    if (j >= this.s.length) this.err('引用符が閉じられていません');
    const tok = foldQuoted(this.s.slice(this.i, j + 1));
    this.i = j + 1;
    return tok;
  }
  private plain(): ConfigValue {
    const m = /^[^,\[\]{}]*?(?=(:([\s\u0001]|,|\]|\}|$))|,|\]|\}|$)/.exec(this.s.slice(this.i));
    const raw = (m ? m[0] : '').replace(/\u0001+/g, ' ').trim();
    this.i += m ? m[0].length : 0;
    if (raw === '') this.err('値がありません');
    if (raw.startsWith('? ') || raw === '?') this.err('複雑なキー（?）は使えません');
    return this.scalar(raw);
  }
}
