import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { JsonPathError, compileJsonPath, jsonPath, jsonPathNodes, type Json } from './jsonPath';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
/** RFC 9535 に準拠した Python の実装（jsonpath-rfc9535）を独立した正解にする。PYORACLE_PATH にその場所を指定する。ない環境では null。 */
const oracle = (cases: { q: string; doc: unknown }[]): any[] | null => {
  const py = `import json,sys,os
p=os.environ.get('PYORACLE_PATH')
if p: sys.path.insert(0,p)
import jsonpath_rfc9535 as jp
out=[]
for c in json.load(sys.stdin):
    try:
        ns=jp.find(c['q'],c['doc'])
        out.append({'ok':True,'nodes':[{'v':n.value,'p':n.path()} for n in ns]})
    except Exception as e:
        out.append({'ok':False,'e':type(e).__name__})
print(json.dumps(out,ensure_ascii=False))`;
  const r = spawnSync('python3', ['-I', '-c', py], { input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 1 << 29, env: process.env });
  if (r.status !== 0) {
    if (/No module named/.test(r.stderr)) return null;
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};
const mine = (q: string, doc: Json): { ok: true; nodes: { v: Json; p: string }[] } | { ok: false } => {
  try { return { ok: true, nodes: jsonPathNodes(q, doc).map((n) => ({ v: n.value, p: n.path })) }; } catch (e) { if (e instanceof JsonPathError) return { ok: false }; throw e; }
};

// RFC 9535 の例文書（5.2 節）
const STORE = { store: { book: [
  { category: 'reference', author: 'Nigel Rees', title: 'Sayings of the Century', price: 8.95 },
  { category: 'fiction', author: 'Evelyn Waugh', title: 'Sword of Honour', price: 12.99 },
  { category: 'fiction', author: 'Herman Melville', title: 'Moby Dick', isbn: '0-553-21311-3', price: 8.99 },
  { category: 'fiction', author: 'J. R. R. Tolkien', title: 'The Lord of the Rings', isbn: '0-395-19395-8', price: 22.99 },
], bicycle: { color: 'red', price: 399 } } } as Json;

describe('RFC 9535 の例（既知の結果）', () => {
  const v = (q: string, doc: Json = STORE) => jsonPath(q, doc);
  it('基本の選択（RFC 1.5 節の表）', () => {
    expect(v('$.store.book[*].author')).toEqual(['Nigel Rees', 'Evelyn Waugh', 'Herman Melville', 'J. R. R. Tolkien']);
    expect(v('$..author')).toEqual(['Nigel Rees', 'Evelyn Waugh', 'Herman Melville', 'J. R. R. Tolkien']);
    expect(v('$.store.*')).toHaveLength(2);
    expect(v('$.store..price')).toEqual([8.95, 12.99, 8.99, 22.99, 399]);
    expect(v('$..book[2].author')).toEqual(['Herman Melville']);
    expect(v('$..book[2].publisher')).toEqual([]);
    expect(v('$..book[-1].title')).toEqual(['The Lord of the Rings']);
    expect(v('$..book[0,1].title')).toEqual(['Sayings of the Century', 'Sword of Honour']);
    expect(v('$..book[:2].title')).toEqual(['Sayings of the Century', 'Sword of Honour']);
    expect(v('$..book[?@.isbn].title')).toEqual(['Moby Dick', 'The Lord of the Rings']);
    expect(v('$..book[?@.price<10].title')).toEqual(['Sayings of the Century', 'Moby Dick']);
    expect(v('$..*').length).toBe(27);
  });
  it('名前・添字・スライス（RFC 2.3 節の例）', () => {
    const o = { o: { j: 1, k: 2 }, a: [5, 3, [{ j: 4 }, { k: 6 }]] } as Json;
    expect(v('$.o[\'j\',\'k\']', o)).toEqual([1, 2]);
    expect(v('$.a[1,0]', o)).toEqual([3, 5]);
    expect(v('$.a[1:]', o)).toHaveLength(2);
    const a = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as Json;
    expect(v('$[1:3]', a)).toEqual(['b', 'c']);
    expect(v('$[5:]', a)).toEqual(['f', 'g']);
    expect(v('$[1:5:2]', a)).toEqual(['b', 'd']);
    expect(v('$[5:1:-2]', a)).toEqual(['f', 'd']);
    expect(v('$[::-1]', a)).toEqual(['g', 'f', 'e', 'd', 'c', 'b', 'a']);
    expect(v('$[::0]', a)).toEqual([]);
    expect(v('$[-1]', a)).toEqual(['g']);
    expect(v('$[-8]', a)).toEqual([]);
    expect(v('$[7]', a)).toEqual([]);
    expect(v('$[-3:]', a)).toEqual(['e', 'f', 'g']);
    expect(v('$[100:200]', a)).toEqual([]);
  });
  it('フィルター: 比較・論理・存在・入れ子・関数（length・count・match・search・value）', () => {
    const d = { a: [3, 5, 1, 2, 4, 6, { b: 'j' }, { b: 'k' }, { b: {} }, { b: 'kilo' }], o: { p: 1, q: 2, r: 3 }, s: 'text' } as Json;
    expect(v('$.a[?@>3.5]', d)).toEqual([5, 4, 6]);
    expect(v('$.a[?@.b]', d)).toHaveLength(4);
    expect(v('$[?@.*]', { x: [1], y: [], z: [2] })).toEqual([[1], [2]]);
    expect(v('$.a[?@.b == "kilo"]', d)).toEqual([{ b: 'kilo' }]);
    expect(v('$.a[?match(@.b, "[jk]")]', d)).toEqual([{ b: 'j' }, { b: 'k' }]);
    expect(v('$.a[?search(@.b, "[jk]")]', d)).toEqual([{ b: 'j' }, { b: 'k' }, { b: 'kilo' }]);
    expect(v('$.a[?!match(@.b, "[jk]")]', d)).toHaveLength(8); // 数 6 つ・{b:{}}・{b:'kilo'}（match は全体に一致）
    expect(v('$.a[?@ > 1 && @ < 5]', d)).toEqual([3, 2, 4]);
    expect(v('$.a[?@ == 1 || @ == 6]', d)).toEqual([1, 6]);
    expect(v('$[?length(@.q) == 0]', { x: { q: [] }, y: { q: [1] } })).toEqual([{ q: [] }]);
    expect(v('$[?count(@.*) > 1]', [{ a: 1, b: 2 }, { a: 1 }])).toEqual([{ a: 1, b: 2 }]);
    expect(v('$[?value(@..color) == "red"]', [{ c: { color: 'red' } }, { c: { color: 'blue' } }])).toEqual([{ c: { color: 'red' } }]);
    expect(v('$[?@.a == $[0].a]', [{ a: 1 }, { a: 1 }, { a: 2 }])).toHaveLength(2); // 絶対クエリ
    expect(v('$[?(@.a == 1)]', [{ a: 1 }])).toHaveLength(1); // 丸括弧
    expect(v('$[?!(@.a == 1 || @.a == 2)]', [{ a: 1 }, { a: 3 }])).toEqual([{ a: 3 }]);
    expect(v('$[?@.a == @.b]', [{}, { a: 1 }, { a: 1, b: 1 }])).toEqual([{}, { a: 1, b: 1 }]); // どちらも Nothing なら等しい
    expect(v('$[?@.a != 1]', [{}, { a: 2 }])).toEqual([{}, { a: 2 }]); // Nothing != 1
    expect(v('$[?@.a < 1]', [{ a: 'x' }, { a: 0 }])).toEqual([{ a: 0 }]); // 型が違えば false
    expect(v('$[?length(@) == 3]', ['abc', 'あいう', '😀😀😀', 'ab', [1, 2, 3]])).toEqual(['abc', 'あいう', '😀😀😀', [1, 2, 3]]); // コードポイントで数える
    expect(v('$[?@ == 1]', [1, 1.0, '1', true])).toEqual([1, 1]);
  });
  it('正規化パスの形式（RFC 2.7 節）: 名前のエスケープ・制御文字・添字', () => {
    const nodes = jsonPathNodes('$..*', { "a'b": [1], 'c\\d': { 'e\nf': 2, '\u0001': 3 } });
    expect(nodes.map((n) => n.path)).toEqual(["$['a\\'b']", "$['c\\\\d']", "$['a\\'b'][0]", "$['c\\\\d']['e\\nf']", "$['c\\\\d']['\\u0001']"]);
  });
  it('名前: 日本語・絵文字・エスケープ（\\u・サロゲートペア・\\/）・シングル / ダブルクォート・__proto__ は自分のプロパティだけ', () => {
    const d = JSON.parse('{"日本語": 1, "😀": 2, "a/b": 3, "\\u00e9": 4, "__proto__": 5, "it\'s": 6}') as Json;
    expect(jsonPath('$.日本語', d)).toEqual([1]);
    expect(jsonPath("$['😀']", d)).toEqual([2]);
    expect(jsonPath("$['\\uD83D\\uDE00']", d)).toEqual([2]);
    expect(jsonPath('$["a\\/b"]', d)).toEqual([3]);
    expect(jsonPath("$['\\u00e9']", d)).toEqual([4]);
    expect(jsonPath("$['__proto__']", d)).toEqual([5]);
    expect(jsonPath("$['it\\'s']", d)).toEqual([6]);
    expect(jsonPath('$["it\'s"]', d)).toEqual([6]);
    expect(jsonPath('$.constructor', {})).toEqual([]);
    expect(jsonPath('$.toString', {})).toEqual([]);
    expect(jsonPath('$.length', [1, 2])).toEqual([]); // 配列の length プロパティは名前セレクターに現れない
  });
  it('構文エラー: 先頭・空白・演算子・関数の型・整数の範囲・範囲外のエスケープ', () => {
    for (const bad of ['', 'a', '$ ', ' $', '$.', '$..', '$[', '$[]', '$[?]', "$['a", '$[01]', '$[-0]', '$[1.5]', '$.a b', '$[?@.a ==]', '$[?@.a = 1]', '$[?length(@.a)]', '$[?length(@.a) == ]', '$[?match(@.a)]', '$[?match(@.a, "x", 1)]', '$[?@.*  == 1]', '$[?@..a == 1]', '$[?count(1) == 1]', '$[?length(@.*) == 1]', '$[?match(@.a, "x") == true]', '$[?foo(@)]', '$[?@.a == null1]', '$[?!@.a == 1]', '$[9007199254740992]', "$['\\x']", "$['\\uD800']", '$["a\nb"]', '$[1:2:3:4]', '$.1a', '$[?true]'])
      expect(() => compileJsonPath(bad), JSON.stringify(bad)).toThrow(JsonPathError);
    for (const ok of ['$', '$.a', '$..a', '$[*]', '$.*', '$..*', '$..[0]', '$[ 1 , 2 ]', '$[?@.a]', '$[?(@.a)]', '$[?@.a==1]', '$[?  @.a  ==  1  ]', '$[1:2:-1]', '$[::]', '$[?length(@.a) == 1]', '$[?match(@.a, "x")]', '$[0:3:1]', '$[-9007199254740991]', '$.日本語', '$[?@.a == 1.5e3]', '$[?@.a == -0]', "$[?@.a == 'x']"])
      expect(() => compileJsonPath(ok), ok).not.toThrow();
    expect(() => compileJsonPath('$[?@.a ==')).toThrow(/位置/);
  });
});

describe('制限（悪意のあるクエリ・巨大な文書）', () => {
  it('ワイルドカードの連鎖による爆発は上限でエラー。深い入れ子の文書での .. もスタックあふれしない。フィルターの入れ子は深さ制限', () => {
    const wide = Array.from({ length: 200 }, () => Array.from({ length: 200 }, () => Array.from({ length: 200 }, () => 1)));
    expect(() => jsonPath('$[*][*][*]', wide as Json, { maxResults: 100_000 })).toThrow(/上限/);
    let deep: Json = 1;
    for (let i = 0; i < 100_000; i++) deep = [deep];
    expect(jsonPath('$..*', deep).length).toBe(100_000);
    expect(() => compileJsonPath('$[?' + '('.repeat(500) + '@.a' + ')'.repeat(500) + ']')).toThrow(JsonPathError);
    expect(() => compileJsonPath('$' + '[?@'.repeat(200) + ']'.repeat(200))).toThrow(JsonPathError);
    const t = Date.now();
    expect(() => jsonPath('$..[?@..[?@..*]]', Array.from({ length: 300 }, () => Array.from({ length: 300 }, () => [1])) as Json, { maxSteps: 1_000_000 })).toThrow(/上限/);
    expect(Date.now() - t).toBeLessThan(10_000);
  });
  it('正規表現の暴走（ReDoS）を起こすクエリでも、入力が短ければ時間内。不正な正規表現は false', () => {
    expect(jsonPath('$[?match(@, "(")]', ['a'])).toEqual([]);
    expect(jsonPath('$[?search(@, "a+")]', ['baab', 'bbb'])).toEqual(['baab']);
    expect(jsonPath('$[?match(@, "a.c")]', ['abc', 'a\nc'])).toEqual(['abc']); // . は \n に一致しない
  });
});

// ------------------------------------------------------------ 参照実装との差分テスト
const randDoc = (r: () => number, d = 0): Json => {
  const t = Math.floor(r() * (d > 3 ? 4 : 7));
  if (t === 0) return Math.floor(r() * 12) - 2;
  if (t === 1) return ['a', 'b', 'ab', 'abc', '', 'x1', '日本', '😀'][Math.floor(r() * 8)]!;
  if (t === 2) return r() < 0.5;
  if (t === 3) return r() < 0.3 ? null : [0.5, 1.5, 2][Math.floor(r() * 3)]!;
  if (t === 4 || t === 5) return Array.from({ length: Math.floor(r() * 5) }, () => randDoc(r, d + 1));
  const o: Record<string, Json> = {};
  for (let i = Math.floor(r() * 5); i > 0; i--) o[['a', 'b', 'c', 'x', 'k1', 'う', 'name'][Math.floor(r() * 7)]!] = randDoc(r, d + 1);
  return o;
};
const randQuery = (r: () => number): string => {
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
  const name = () => pick(['a', 'b', 'c', 'x', 'k1', 'う', 'name']);
  const lit = () => pick(['1', '2', '0', '-1', '1.5', '"a"', "'b'", '"ab"', 'true', 'false', 'null', '""']);
  const singular = (root: string) => root + Array.from({ length: Math.floor(r() * 3) }, () => (r() < 0.8 ? '.' + name() : `[${pick([0, 1, -1])}]`)).join('');
  const filterQuery = () => pick(['@', '@.a', '@.b', '@[0]', '@.*', '@[*]', '@..a', '@.a.b', '$.a', '$[0]', '@.c[?@ > 1]']);
  const cmp = (): string => `${pick([singular('@'), singular('$'), lit(), `length(${singular('@')})`, `count(${filterQuery()})`, `value(${filterQuery()})`])} ${pick(['==', '!=', '<', '<=', '>', '>='])} ${pick([lit(), singular('@'), `length(${singular('@')})`, `count(${filterQuery()})`])}`;
  const test = (): string => pick([filterQuery(), `match(${singular('@')}, ${pick(['"a"', '"a.*"', '"[a-c]+"', '"."', '"ab?"'])})`, `search(${singular('@')}, ${pick(['"a"', '"b+"', '"^a"'])})`]);
  const expr = (d: number): string => {
    const t = r();
    if (d > 2 || t < 0.45) return pick([cmp, test])();
    if (t < 0.6) return `!${r() < 0.5 ? test() : `(${expr(d + 1)})`}`;
    if (t < 0.8) return `${expr(d + 1)} && ${expr(d + 1)}`;
    if (t < 0.92) return `${expr(d + 1)} || ${expr(d + 1)}`;
    return `(${expr(d + 1)})`;
  };
  const sel = (): string => {
    const t = r();
    if (t < 0.2) return `'${name()}'`;
    if (t < 0.35) return String(pick([0, 1, 2, -1, -2, 5]));
    if (t < 0.45) return '*';
    if (t < 0.6) return `${pick(['', '0', '1', '-2'])}:${pick(['', '2', '-1', '10'])}${r() < 0.5 ? ':' + pick(['', '1', '2', '-1', '-2', '0']) : ''}`;
    return `?${expr(0)}`;
  };
  let q = '$';
  for (let i = 1 + Math.floor(r() * 3); i > 0; i--) {
    const t = r();
    const d = r() < 0.25 ? '..' : '';
    if (t < 0.3) q += d ? `..${name()}` : `.${name()}`;
    else if (t < 0.4) q += d ? '..*' : '.*';
    else q += `${d}[${Array.from({ length: r() < 0.8 ? 1 : 2 }, sel).join(',')}]`;
  }
  return q;
};
/**
 * 参照実装の側の制限・不具合で、比べられないケース:
 * - 式の入れ子が深いと JSONPathRecursionError で拒否する（RFC の文法には合っている）
 * - メンバー名の簡略形（.name）で、2 文字目以降の U+1100 以上の文字を拒否する（正規表現の \u10FFFF の書き間違い。RFC は 2 文字目以降も U+80〜U+D7FF・U+E000〜U+10FFFF を許す）
 */
const refLimit = (q: string, e: { ok: boolean; e?: string }): boolean =>
  (!e.ok && e.e === 'JSONPathRecursionError') || (!e.ok && e.e === 'JSONPathSyntaxError' && /[A-Za-z0-9_\u0080-\u{10ffff}][\u1100-\ud7ff\ue000-\u{10ffff}]/u.test(q));
/** 参照実装は、! を RFC より緩く受け付ける（!!@.a や、比較の前の ! など。RFC の文法では ! は存在テストか丸括弧の前に 1 つだけ）。こちらが拒否して参照が受理し、! を含むときは比べない。 */
const refLenientNot = (q: string, mineOk: boolean, e: { ok: boolean }): boolean => !mineOk && e.ok && /!(?!=)/.test(q);
describe('RFC 9535 準拠の参照実装（jsonpath-rfc9535）との差分テスト', () => {
  it('ランダムなクエリ × ランダムな文書 20000 組で、構文エラーの判定・選ばれた値・正規化パス（順序も）が一致する', () => {
    const r = rng(99);
    const cases = Array.from({ length: 20_000 }, () => ({ q: randQuery(r), doc: randDoc(r) as unknown }));
    const exp = oracle(cases);
    if (!exp) return; // 参照実装がない環境では飛ばす
    const bad: string[] = [];
    let okCount = 0;
    let skipped = 0;
    let nonEmpty = 0;
    cases.forEach((c, i) => {
      const m = mine(c.q, c.doc as Json);
      const e = exp[i];
      if (refLimit(c.q, e) || refLenientNot(c.q, m.ok, e)) { skipped++; return; }
      if (m.ok !== e.ok) bad.push(`${c.q}\n  自分: ${m.ok ? '受理' : '拒否'}  参照: ${e.ok ? '受理' : '拒否(' + e.e + ')'}  文書: ${JSON.stringify(c.doc).slice(0, 100)}`);
      else if (m.ok) {
        okCount++;
        if (e.nodes.length) nonEmpty++;
        if (JSON.stringify(m.nodes) !== JSON.stringify(e.nodes)) bad.push(`${c.q}\n  文書: ${JSON.stringify(c.doc).slice(0, 120)}\n  自分: ${JSON.stringify(m.nodes).slice(0, 200)}\n  参照: ${JSON.stringify(e.nodes).slice(0, 200)}`);
      }
    });
    expect(bad.slice(0, 4)).toEqual([]);
    expect(skipped).toBeLessThan(cases.length * 0.1);
    expect(okCount).toBeGreaterThan(14_000);
    expect(nonEmpty).toBeGreaterThan(1000); // 空の結果ばかりの試験にならない
  });
  it('正しいクエリをランダムに壊した 8000 件で、受理・拒否と結果が一致する（構文の厳密さ）', () => {
    const r = rng(7);
    const chars = ['$', '@', '.', '..', '[', ']', '(', ')', '?', '!', '&&', '||', ',', ':', '*', "'", '"', ' ', '-', '0', '1', 'a', '=', '<', '\\', '\n'];
    const cases = Array.from({ length: 8000 }, () => {
      let q = randQuery(r);
      for (let k = 1 + Math.floor(r() * 2); k > 0 && q.length; k--) {
        const p = Math.floor(r() * q.length);
        const op = Math.floor(r() * 3);
        if (op === 0) q = q.slice(0, p) + q.slice(p + 1);
        else if (op === 1) q = q.slice(0, p) + chars[Math.floor(r() * chars.length)] + q.slice(p);
        else q = q.slice(0, p) + chars[Math.floor(r() * chars.length)] + q.slice(p + 1);
      }
      return { q, doc: randDoc(r) as unknown };
    });
    const exp = oracle(cases);
    if (!exp) return;
    const bad: string[] = [];
    cases.forEach((c, i) => {
      const m = mine(c.q, c.doc as Json);
      const e = exp[i];
      if (refLimit(c.q, e) || refLenientNot(c.q, m.ok, e)) return;
      if (m.ok !== e.ok) bad.push(`${JSON.stringify(c.q)}  自分: ${m.ok ? '受理' : '拒否'}  参照: ${e.ok ? '受理' : '拒否(' + e.e + ')'}`);
      else if (m.ok && JSON.stringify(m.nodes) !== JSON.stringify(e.nodes)) bad.push(`${JSON.stringify(c.q)}: 結果が違う`);
    });
    expect(bad.slice(0, 8)).toEqual([]);
  });
});
