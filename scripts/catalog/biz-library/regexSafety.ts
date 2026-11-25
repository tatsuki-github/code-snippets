// 正規表現の ReDoS（入力によって処理時間が爆発する）の静的な点検と、利用者が入力した検索語・パターンの安全な扱い。
// JavaScript の正規表現はバックトラックするので、(a+)+ や (a|ab)* のような形に、少し長い「合いそうで合わない」入力を
// 与えると CPU を何秒も占有する（サーバー全体が止まる）。
// - 入れ子の繰り返し（(a+)+ / (\w+\s?)*）・重なる選択肢の繰り返し（(a|a)* / (\d|\w)+）は high（指数的）
// - 隣り合う重なる繰り返し（\d+\d+ / .*.* / \s*\s*）は medium（多項式的。長い入力で遅い）
// - 判定は近似（文字の重なりは代表の文字で調べる）。ここで通っても入力の長さの上限は必ず設ける

type CharSet = boolean[]; // SAMPLE の各文字に合うか
type Node =
  | { t: 'seq'; items: Node[] }
  | { t: 'alt'; branches: Node[] }
  | { t: 'group'; body: Node; look: boolean }
  | { t: 'char'; set: CharSet }
  | { t: 'assert' }
  | { t: 'backref' }
  | { t: 'quant'; body: Node; min: number; max: number };

const SAMPLE = [...Array.from({ length: 128 }, (_, i) => String.fromCharCode(i)), ...[0xe9, 0x3042, 0x6f22, 0xa0, 0x2028, 0x416].map((c) => String.fromCharCode(c))];
const setOf = (pred: (c: string) => boolean): CharSet => SAMPLE.map(pred);
const ANY: CharSet = setOf((c) => c !== '\n' && c !== '\r' && c !== String.fromCharCode(0x2028));
const union = (a: CharSet, b: CharSet) => a.map((x, i) => x || b[i]!);
const overlap = (a: CharSet, b: CharSet) => a.some((x, i) => x && b[i]);
const EMPTY: CharSet = SAMPLE.map(() => false);

export class RegexParseError extends Error {}

const classEscape = (e: string, flags: string): ((c: string) => boolean) | null => {
  switch (e) {
    case 'd':
      return (c) => /\d/.test(c);
    case 'D':
      return (c) => !/\d/.test(c);
    case 'w':
      return (c) => /\w/.test(c);
    case 'W':
      return (c) => !/\w/.test(c);
    case 's':
      return (c) => /\s/.test(c);
    case 'S':
      return (c) => !/\s/.test(c);
  }
  void flags;
  return null;
};

function parse(src: string, flags: string): Node {
  let i = 0;
  const ci = flags.includes('i');
  const lit = (ch: string): CharSet => setOf((c) => c === ch || (ci && c.toLowerCase() === ch.toLowerCase()));
  const parseEscapeChar = (): string => {
    const e = src[i++];
    if (e === undefined) throw new RegexParseError('末尾が \\');
    if (e === 'u' && /^[0-9a-fA-F]{4}/.test(src.slice(i))) return String.fromCharCode(parseInt(src.slice(i, (i += 4)), 16));
    if (e === 'x' && /^[0-9a-fA-F]{2}/.test(src.slice(i))) return String.fromCharCode(parseInt(src.slice(i, (i += 2)), 16));
    return ({ n: '\n', r: '\r', t: '\t', f: '\f', v: '\v', '0': '\0' } as Record<string, string>)[e] ?? e;
  };
  const parseClass = (): Node => {
    i++; // [
    const neg = src[i] === '^';
    if (neg) i++;
    const preds: ((c: string) => boolean)[] = [];
    let first = true;
    while (i < src.length && (src[i] !== ']' || first)) {
      first = false;
      let a: string;
      if (src[i] === '\\') {
        i++;
        const p = classEscape(src[i]!, flags);
        if (p) {
          i++;
          preds.push(p);
          continue;
        }
        a = parseEscapeChar();
      } else a = src[i++]!;
      if (src[i] === '-' && src[i + 1] !== ']' && i + 1 < src.length) {
        i++;
        const b = src[i] === '\\' ? (i++, parseEscapeChar()) : src[i++]!;
        const lo = a.charCodeAt(0),
          hi = b.charCodeAt(0);
        preds.push((c) => {
          const x = c.charCodeAt(0);
          return (
            (x >= lo && x <= hi) ||
            (ci && ((c.toLowerCase().charCodeAt(0) >= lo && c.toLowerCase().charCodeAt(0) <= hi) || (c.toUpperCase().charCodeAt(0) >= lo && c.toUpperCase().charCodeAt(0) <= hi)))
          );
        });
      } else preds.push((c) => c === a || (ci && c.toLowerCase() === a.toLowerCase()));
    }
    if (src[i] !== ']') throw new RegexParseError('[ が閉じていない');
    i++;
    const s = setOf((c) => preds.some((p) => p(c)));
    return { t: 'char', set: neg ? s.map((x) => !x) : s };
  };
  const parseAlt = (): Node => {
    const branches: Node[] = [parseSeq()];
    while (src[i] === '|') {
      i++;
      branches.push(parseSeq());
    }
    return branches.length === 1 ? branches[0]! : { t: 'alt', branches };
  };
  const parseSeq = (): Node => {
    const items: Node[] = [];
    while (i < src.length && src[i] !== '|' && src[i] !== ')') {
      let atom: Node;
      const c = src[i]!;
      if (c === '(') {
        i++;
        let look = false;
        if (src.startsWith('?:', i)) i += 2;
        else if (src.startsWith('?=', i) || src.startsWith('?!', i)) ((i += 2), (look = true));
        else if (src.startsWith('?<=', i) || src.startsWith('?<!', i)) ((i += 3), (look = true));
        else if (src.startsWith('?<', i)) i = src.indexOf('>', i) + 1;
        const body = parseAlt();
        if (src[i] !== ')') throw new RegexParseError('( が閉じていない');
        i++;
        atom = { t: 'group', body, look };
      } else if (c === '[') atom = parseClass();
      else if (c === '.') (i++, (atom = { t: 'char', set: flags.includes('s') ? SAMPLE.map(() => true) : ANY }));
      else if (c === '^' || c === '$') (i++, (atom = { t: 'assert' }));
      else if (c === '\\') {
        i++;
        const e = src[i]!;
        const p = classEscape(e, flags);
        if (p) (i++, (atom = { t: 'char', set: setOf(p) }));
        else if (e === 'b' || e === 'B') (i++, (atom = { t: 'assert' }));
        else if (/[1-9]/.test(e) || (e === 'k' && src[i + 1] === '<')) {
          atom = { t: 'backref' };
          i = e === 'k' ? src.indexOf('>', i) + 1 : i + /^\d+/.exec(src.slice(i))![0].length;
        } else if (e === 'p' || e === 'P') {
          i = src.indexOf('}', i) + 1;
          atom = { t: 'char', set: ANY }; // Unicode プロパティは「何でも」とみなす（保守的）
        } else atom = { t: 'char', set: lit(parseEscapeChar()) };
      } else if ('*+?'.includes(c)) throw new RegexParseError(`繰り返しの対象が無い: 位置 ${i}`);
      else (i++, (atom = { t: 'char', set: lit(c) }));

      // 繰り返し
      const q = /^(?:([*+?])|\{(\d+)(?:(,)(\d*))?\})\??/.exec(src.slice(i));
      if (q) {
        i += q[0].length;
        const min = q[1] === '+' ? 1 : q[1] ? 0 : Number(q[2]);
        const max = q[1] === '?' ? 1 : q[1] ? Infinity : q[3] ? (q[4] ? Number(q[4]) : Infinity) : Number(q[2]);
        atom = { t: 'quant', body: atom, min, max };
      }
      items.push(atom);
    }
    return { t: 'seq', items };
  };
  const n = parseAlt();
  if (i < src.length) throw new RegexParseError(`余分な ) : 位置 ${i}`);
  return n;
}

const canBeEmpty = (n: Node): boolean =>
  n.t === 'seq'
    ? n.items.every(canBeEmpty)
    : n.t === 'alt'
      ? n.branches.some(canBeEmpty)
      : n.t === 'group'
        ? n.look || canBeEmpty(n.body)
        : n.t === 'quant'
          ? n.min === 0 || canBeEmpty(n.body)
          : n.t !== 'char';
/** その部分が消費しうる文字（すべて） */
const chars = (n: Node): CharSet =>
  n.t === 'char'
    ? n.set
    : n.t === 'seq'
      ? n.items.reduce((a, x) => union(a, chars(x)), EMPTY)
      : n.t === 'alt'
        ? n.branches.reduce((a, x) => union(a, chars(x)), EMPTY)
        : n.t === 'group'
          ? n.look
            ? EMPTY
            : chars(n.body)
          : n.t === 'quant'
            ? chars(n.body)
            : n.t === 'backref'
              ? ANY
              : EMPTY;
/** 最初に消費しうる文字 */
const firsts = (n: Node): CharSet => {
  if (n.t === 'char') return n.set;
  if (n.t === 'seq') {
    let s = EMPTY;
    for (const x of n.items) {
      s = union(s, firsts(x));
      if (!canBeEmpty(x)) break;
    }
    return s;
  }
  if (n.t === 'alt') return n.branches.reduce((a, x) => union(a, firsts(x)), EMPTY);
  if (n.t === 'group') return n.look ? EMPTY : firsts(n.body);
  if (n.t === 'quant') return firsts(n.body);
  return n.t === 'backref' ? ANY : EMPTY;
};

/** 最後に消費しうる文字 */
const lasts = (n: Node): CharSet => {
  if (n.t === 'char') return n.set;
  if (n.t === 'seq') {
    let s = EMPTY;
    for (const x of [...n.items].reverse()) {
      s = union(s, lasts(x));
      if (!canBeEmpty(x)) break;
    }
    return s;
  }
  if (n.t === 'alt') return n.branches.reduce((a, x) => union(a, lasts(x)), EMPTY);
  if (n.t === 'group') return n.look ? EMPTY : lasts(n.body);
  if (n.t === 'quant') return lasts(n.body);
  return n.t === 'backref' ? ANY : EMPTY;
};

const LIMIT = 32; // これより大きい上限の繰り返しは「無制限」と同じく扱う
const unbounded = (n: Node): n is Extract<Node, { t: 'quant' }> => n.t === 'quant' && n.max > LIMIT && !canBeEmptyOnly(n.body);
const canBeEmptyOnly = (n: Node) => chars(n).every((x) => !x);
const unwrap = (n: Node): Node => (n.t === 'group' && !n.look ? unwrap(n.body) : n.t === 'seq' && n.items.length === 1 ? unwrap(n.items[0]!) : n);

export type RegexIssue = { level: 'high' | 'medium'; kind: 'nested-quantifier' | 'overlapping-alternation' | 'adjacent-quantifiers' | 'backreference'; message: string };

export function analyzeRegex(re: RegExp | string, flags = ''): RegexIssue[] {
  const src = typeof re === 'string' ? re : re.source;
  const fl = typeof re === 'string' ? flags : re.flags;
  const root = parse(src, fl);
  const issues: RegexIssue[] = [];
  const add = (x: RegexIssue) => {
    if (!issues.some((y) => y.kind === x.kind && y.message === x.message)) issues.push(x);
  };

  const visit = (n: Node, insideUnbounded: boolean) => {
    if (n.t === 'quant') {
      const u = unbounded(n);
      if (u) {
        const body = unwrap(n.body);
        // 入れ子: 繰り返しの中に、区切り無しで繰り返せる無制限の繰り返しがある
        const items = body.t === 'seq' ? body.items : [body];
        for (const inner of items.map(unwrap)) {
          if (!unbounded(inner)) continue;
          const others = items.map(unwrap).filter((x) => x !== inner);
          const separated = others.some((x) => !canBeEmpty(x) && !overlap(chars(x), chars(inner)));
          if (!separated)
            add({ level: 'high', kind: 'nested-quantifier', message: `繰り返しの中に繰り返しがある（${describe(src)}）。(a+)+ のように、合わない入力で指数的に遅くなる` });
        }
        // 重なる選択肢の繰り返し
        const alt = body.t === 'alt' ? body : null;
        if (alt) {
          for (let a = 0; a < alt.branches.length; a++)
            for (let b = a + 1; b < alt.branches.length; b++)
              if (overlap(firsts(alt.branches[a]!), firsts(alt.branches[b]!)))
                add({
                  level: 'high',
                  kind: 'overlapping-alternation',
                  message: `繰り返しの中の選択肢が同じ文字で始まりうる（${describe(src)}）。(a|ab)* のように指数的に遅くなる`,
                });
        }
      }
      visit(n.body, insideUnbounded || u);
      return;
    }
    if (n.t === 'seq') {
      // 隣り合う重なる無制限の繰り返し（間が空にできるものだけ）
      const its = n.items;
      for (let a = 0; a < its.length; a++) {
        const x = unwrap(its[a]!);
        if (!unbounded(x)) continue;
        for (let b = a + 1; b < its.length; b++) {
          const y = unwrap(its[b]!);
          // x の最後と y の最初が同じ文字になりうるとき、同じ並びをどちらが受け持つかの分け方が入力の長さに比例して増える
          if (unbounded(y) && overlap(lasts(x), firsts(y))) {
            add({
              level: 'medium',
              kind: 'adjacent-quantifiers',
              message: `重なる繰り返しが並んでいる（${describe(src)}）。\\d+\\d+ や .*.* のように長い入力で多項式的に遅くなる`,
            });
            break;
          }
          if (!canBeEmpty(its[b]!)) break; // 必ず 1 文字以上を消費する区切りがあれば分け方は増えない
        }
      }
      for (const it of its) visit(it, insideUnbounded);
      return;
    }
    if (n.t === 'alt') return n.branches.forEach((b) => visit(b, insideUnbounded));
    if (n.t === 'group') return visit(n.body, insideUnbounded);
    if (n.t === 'backref' && insideUnbounded) add({ level: 'medium', kind: 'backreference', message: '繰り返しの中の後方参照（遅くなりやすい）' });
  };
  visit(root, false);
  return issues;
}

const describe = (src: string) => (src.length > 40 ? src.slice(0, 37) + '...' : src);

/** 文字列をそのまま探すための正規表現に（利用者の検索語を new RegExp に入れるとき必ず通す） */
export const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');

export class UnsafeRegexError extends Error {
  constructor(readonly issues: RegexIssue[]) {
    super(`危険な正規表現: ${issues.map((x) => x.message).join(' / ')}`);
  }
}

/**
 * 利用者が入力したパターン（ログの検索・入力欄の検証ルールの設定画面など）を、点検してからコンパイルする。
 * 長さ・使える記法を絞り、medium も拒否するのが既定。照合する文字列の長さにも上限を設けること（maxInput）。
 */
export function compileUserRegex(pattern: string, opts: { flags?: string; maxLength?: number; allowMedium?: boolean; allowBackrefs?: boolean; allowLookaround?: boolean } = {}) {
  if (pattern.length > (opts.maxLength ?? 200))
    throw new UnsafeRegexError([{ level: 'high', kind: 'nested-quantifier', message: `パターンが長すぎる（${opts.maxLength ?? 200} 文字まで）` }]);
  const flags = (opts.flags ?? '').replace(/[^imsu]/g, '');
  if (!opts.allowBackrefs && /\\[1-9]|\\k</.test(pattern)) throw new UnsafeRegexError([{ level: 'medium', kind: 'backreference', message: '後方参照は使えない' }]);
  if (!opts.allowLookaround && /\(\?<?[=!]/.test(pattern)) throw new UnsafeRegexError([{ level: 'medium', kind: 'backreference', message: '先読み・後読みは使えない' }]);
  let re: RegExp;
  try {
    re = new RegExp(pattern, flags);
  } catch (e) {
    throw new RegexParseError(`正規表現として不正: ${(e as Error).message}`);
  }
  const issues = analyzeRegex(pattern, flags).filter((x) => x.level === 'high' || !opts.allowMedium);
  if (issues.length) throw new UnsafeRegexError(issues);
  return re;
}

/** 入力の長さを制限して照合する（点検をすり抜けた遅い正規表現の被害を小さくする） */
export const testLimited = (re: RegExp, input: string, maxInput = 10_000) => {
  if (input.length > maxInput) throw new RangeError(`入力が長すぎる（${maxInput} 文字まで）`);
  re.lastIndex = 0;
  return re.test(input);
};
