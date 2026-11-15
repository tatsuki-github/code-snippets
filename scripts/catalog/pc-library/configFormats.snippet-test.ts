import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { ConfigParseError, parseToml, parseYaml, parseYamlAll } from './configFormats';

{

const PY = `
import json,sys,tomllib,datetime,math
def canon(v):
    if isinstance(v,bool): return v
    if isinstance(v,int): return v if abs(v)<2**53 else {"$int":str(v)}
    if isinstance(v,float):
        if math.isnan(v): return {"$f":"nan"}
        if math.isinf(v): return {"$f":"inf" if v>0 else "-inf"}
        return v
    if isinstance(v,datetime.datetime): return v.isoformat()
    if isinstance(v,(datetime.date,datetime.time)): return v.isoformat()
    if isinstance(v,dict): return {k:canon(x) for k,x in v.items()}
    if isinstance(v,list): return [canon(x) for x in v]
    return v
out=[]
for t in json.load(sys.stdin):
    try: out.append({"ok":True,"v":canon(tomllib.loads(t))})
    except Exception as e: out.append({"ok":False,"e":str(e)})
print(json.dumps(out))
`;
const oracle = (docs: string[]): { ok: boolean; v?: unknown; e?: string }[] | null => {
  const r = spawnSync('python3', ['-I', '-c', PY], { input: JSON.stringify(docs), encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    if (/No module named|ModuleNotFoundError|ImportError/.test(r.stderr)) return null; // 参照実装（tomllib / PyYAML）がない環境では飛ばす
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};
const DT = /^\d{4}-\d{2}-\d{2}([Tt ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|z|[+-]\d{2}:\d{2})?)?$|^\d{2}:\d{2}:\d{2}(\.\d+)?$/;
const canonDt = (s: string): string => {
  if (!DT.test(s)) return s;
  return s.replace(/[tT ]/, 'T').replace(/[zZ]$/, '+00:00').replace(/\.(\d+)/, (_, f: string) => { const g = f.padEnd(6, '0').slice(0, 6); return /^0+$/.test(g) ? '' : '.' + g; });
};
const norm = (v: unknown): unknown => {
  if (typeof v === 'bigint') return { $int: String(v) };
  if (typeof v === 'number') return Number.isNaN(v) ? { $f: 'nan' } : v === Infinity ? { $f: 'inf' } : v === -Infinity ? { $f: '-inf' } : v;
  if (typeof v === 'string') return canonDt(v);
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)]));
  return v;
};
const mine = (t: string): { ok: boolean; v?: unknown; e?: string } => {
  try { return { ok: true, v: norm(parseToml(t)) }; } catch (e) { return { ok: false, e: (e as Error).message }; }
};
const strip = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' && Object.is(x, -0) ? 0 : x)));

const VALID = [
  'a = 1', 'title = "TOML Example"\n[owner]\nname = "Tom Preston-Werner"\ndob = 1979-05-27T07:32:00-08:00\n',
  '[database]\nenabled = true\nports = [ 8000, 8001, 8002 ]\ndata = [ ["delta", "phi"], [3.14] ]\ntemp_targets = { cpu = 79.5, case = 72.0 }\n[servers]\n[servers.alpha]\nip = "10.0.0.1"\nrole = "frontend"\n[servers.beta]\nip = "10.0.0.2"\n',
  'key = "value"\nbare_key = "v"\nbare-key = "v"\n1234 = "v"\n"127.0.0.1" = "v"\n"character encoding" = "v"\n\'quoted "value"\' = "v"\n', 'name = "Orange"\nphysical.color = "orange"\nphysical.shape = "round"\nsite."google.com" = true\n', 'fruit.name = "banana"\nfruit. color = "yellow"\nfruit . flavor = "banana"\n',
  'str = "I\'m a string. \\"You can quote me\\". Name\\tJos\\u00E9\\nLocation\\tSF."', 'str1 = """\nRoses are red\nViolets are blue"""\nstr2 = """\nThe quick brown \\\n\n  fox jumps over \\\n    the lazy dog."""\nstr3 = """\\\n       The quick brown \\\n       fox jumps over \\\n       the lazy dog.\\\n       """\n',
  "winpath = 'C:\\Users\\nodejs\\templates'\nregex = '<\\i\\c*\\s*>'\nre = '''\nI [dw]on't need \\d{2} apples'''\nlines = '''\nThe first newline is\ntrimmed in raw strings.\n   All other whitespace\n   is preserved.\n'''\n",
  'q1 = """Here are two quotation marks: "". Simple enough."""\nq2 = """Here are three quotation marks: ""\\"."""\nq3 = """"This," she said, "is just a pointless statement.""""\n',
  'int1 = +99\nint2 = 42\nint3 = 0\nint4 = -17\nint5 = 1_000\nint6 = 5_349_221\nint7 = 53_49_221\nint8 = 1_2_3_4_5\nhex1 = 0xDEADBEEF\nhex2 = 0xdeadbeef\nhex3 = 0xdead_beef\noct1 = 0o01234567\noct2 = 0o755\nbin1 = 0b11010110\n',
  'flt1 = +1.0\nflt2 = 3.1415\nflt3 = -0.01\nflt4 = 5e+22\nflt5 = 1e06\nflt6 = -2E-2\nflt7 = 6.626e-34\nflt8 = 224_617.445_991_228\nsf1 = inf\nsf2 = +inf\nsf3 = -inf\nsf4 = nan\nsf5 = +nan\nsf6 = -nan\n',
  'bool1 = true\nbool2 = false\n', 'odt1 = 1979-05-27T07:32:00Z\nodt2 = 1979-05-27T00:32:00-07:00\nodt3 = 1979-05-27T00:32:00.999999-07:00\nodt4 = 1979-05-27 07:32:00Z\nldt1 = 1979-05-27T07:32:00\nldt2 = 1979-05-27T00:32:00.999999\nld1 = 1979-05-27\nlt1 = 07:32:00\nlt2 = 00:32:00.999999\n',
  'integers = [ 1, 2, 3 ]\ncolors = [ "red", "yellow", "green" ]\nnested_arrays_of_ints = [ [ 1, 2 ], [3, 4, 5] ]\nnested_mixed_array = [ [ 1, 2 ], ["a", "b", "c"] ]\nstring_array = [ "all", \'strings\', """are the same""", \'\'\'type\'\'\' ]\nnumbers = [ 0.1, 0.2, 0.5, 1, 2, 5 ]\ncontributors = [\n  "Foo Bar <foo@example.com>",\n  { name = "Baz Qux", email = "bazqux@example.com", url = "https://example.com/bazqux" }\n]\nhosts = [\n  "alpha",\n  "omega"\n]\nm = [ 1, 2, ]\n',
  '[table-1]\nkey1 = "some string"\nkey2 = 123\n\n[table-2]\nkey1 = "another string"\nkey2 = 456\n', '[dog."tater.man"]\ntype.name = "pug"\n', '[a.b.c]\n[a]\nx = 1\n', '# [x.y.z.w] to create\n[x.y.z.w]\n[x]\nq = 1\n',
  '[fruit]\napple.color = "red"\napple.taste.sweet = true\n[fruit.apple.texture]\nsmooth = true\n'.replace('[fruit.apple.texture]\nsmooth = true\n', ''), 'point = { x = 1, y = 2 }\nanimal = { type.name = "pug" }\nempty = {}\n',
  '[[products]]\nname = "Hammer"\nsku = 738594937\n\n[[products]]  # empty table within the array\n\n[[products]]\nname = "Nail"\nsku = 284758393\n\ncolor = "gray"\n',
  '[[fruits]]\nname = "apple"\n[fruits.physical]\ncolor = "red"\nshape = "round"\n[[fruits.varieties]]\nname = "red delicious"\n[[fruits.varieties]]\nname = "granny smith"\n[[fruits]]\nname = "banana"\n[[fruits.varieties]]\nname = "plantain"\n',
  '# comment\n\n  key = "v" # trailing\n\n\t\nk2 = 1\r\nk3 = 2\r\n', '"" = "empty key"', 'a = [\n# comment\n1, # c\n2\n]\n', 'x = """a\r\nb"""', 'a.b.c = 1\na.b.d = 2\n[z]\n', 'k = "\\U0001F600 \\u00e9"', 'k = \'\'\'\'\'\'', 'k=""', 'k = "a\\\\b"', 'big = 9223372036854775807\nneg = -9223372036854775808\n', 'k = 1979-05-27T07:32:00+09:00\nz = 24:00:00'.replace('\nz = 24:00:00', ''),
  'a = 0.0\nb = -0.0\nc = 0e0\nd = 1.0e1_0\n', 'a = [[1, 2], [3]]\nb = [{a=1}, {b=2}]\n', 'name = "x"\n[a]\nb = 1\n[a.c]\nd = 2\n[e]\n', "k = '''a''''", 'a = { b = { c = [1, { d = 2 }] } }',
];
const INVALID = [
  'a = ', 'a', '= 1', 'a = 1 b = 2', 'a = 1\na = 2', '[a]\n[a]', 'a = 1\n[a]', '[a]\nb = 1\n[a.b]', 'a = "unterminated', "a = 'unterminated", 'a = """x', 'a = 01', 'a = 1__0', 'a = _1', 'a = 1_', 'a = 0x', 'a = +0x10', 'a = 1.', 'a = .5', 'a = 1.e3', 'a = 1e', 'a = +inf1', 'a = tru', 'a = True', 'a = [1, 2', 'a = {x=1,}', 'a = {x=1\n}', 'a = [1,,2]', 'a = {a=1, a=2}', 'a.b = 1\na = 2', 'a = 1\na.b = 2',
  'a = 1979-13-01', 'a = 1979-02-30', 'a = 25:00:00', 'a = 1979-05-27T25:00:00', 'a = "\\q"', 'a = "\\u12"', 'a = "\\uD800"', 'a = "tab\there"'.replace('\\t', '\u0001'), '[a.]', '[.a]', '[a..b]', '[[a]\n', '[a]]', '[[a]]\n[a]', '[a]\nx=1\n[[a]]', 'a = [1]\n[[a]]', 'a = {b=1}\n[a.c]', 'a = {b=1}\n[a]', '[a]\nb.c = 1\n[a.b]', 'k = """a"""" ', "k = '''a'''''", 'a = "x" # ok\nb = "y" z', 'a = 1\r\n\rb = 2', '"a = 1', 'a = [\n1\n2\n]', 'x = { y = 1 } z = 2', 'a = 1 # \u0001', 'key with space = 1', 'a = "\\\n"', "a = '\n'",
  '[a]\nb = 1\n[a.b.c]', 'a = [1]\na.b = 2', '[a.b]\n[a]\n[a.b]', 'fruit = []\n[[fruit]]', '[[a.b]]\n[a]\nb = 1', 'a = 0b102', 'a = 0o78', 'a = 0xg', 'a = 1e+', 'a = -nan1', 'x = +1_000_', 'a = "a"b',
];
describe('TOML（Python の tomllib と照合）', () => {
  it('正しい文書: 手書きの例 — 値が一致', () => {
    const exp = oracle(VALID);
    if (!exp) return;
    VALID.forEach((t, i) => {
      const m = mine(t);
      expect(exp[i]!.ok, `tomllib が拒否: ${JSON.stringify(t)} ${exp[i]!.e}`).toBe(true);
      expect(m.ok, `拒否された: ${JSON.stringify(t)} ${m.e}`).toBe(true);
      expect(strip(m.v), JSON.stringify(t)).toEqual(strip(exp[i]!.v));
    });
  });
  it('正しくない文書: tomllib が拒否するものは、こちらも拒否する（受理の一致も）', () => {
    const exp = oracle(INVALID);
    if (!exp) return;
    const diffs: string[] = [];
    INVALID.forEach((t, i) => { if (mine(t).ok !== exp[i]!.ok) diffs.push(`${JSON.stringify(t)} → 自分:${mine(t).ok} tomllib:${exp[i]!.ok}`); });
    expect(diffs).toEqual([]);
  });
  it('64 ビットを超える整数は、仕様どおり拒否する（tomllib は受理するが、TOML 1.0 では 64 ビット符号つき整数）', () => {
    expect(mine('a = 9223372036854775808').ok).toBe(false);
    expect(mine('a = -9223372036854775809').ok).toBe(false);
    expect(mine('a = 9223372036854775807').ok).toBe(true);
  });
  it('ランダムに壊した文書 4000 件で、受理・拒否と値が tomllib と一致', () => {
    let seed = 11;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const chars = ['"', "'", '[', ']', '{', '}', '=', '.', ' ', '#', '\n', ',', '0', '1', 'a', '\\', '_', '-', '+', ':', 'T', 'Z', 'e', 'x'];
    const docs: string[] = [];
    for (let n = 0; n < 4000; n++) {
      let t = VALID[Math.floor(r() * VALID.length)]!;
      for (let k = 1 + Math.floor(r() * 3); k > 0 && t.length; k--) {
        const p = Math.floor(r() * t.length);
        const op = Math.floor(r() * 4);
        if (op === 0) t = t.slice(0, p) + t.slice(p + 1);
        else if (op === 1) t = t.slice(0, p) + chars[Math.floor(r() * chars.length)] + t.slice(p);
        else if (op === 2) t = t.slice(0, p) + chars[Math.floor(r() * chars.length)] + t.slice(p + 1);
        else { const ls = t.split('\n'); const i = Math.floor(r() * ls.length); ls.splice(Math.floor(r() * ls.length), 0, ls[i]!); t = ls.join('\n'); }
      }
      docs.push(t);
    }
    const exp = oracle(docs);
    if (!exp) return;
    const diffs: string[] = [];
    docs.forEach((t, i) => {
      const m = mine(t);
      if (m.ok !== exp[i]!.ok) diffs.push(`${m.ok ? '自分だけ受理' : '自分だけ拒否'}: ${JSON.stringify(t)} [${m.e ?? exp[i]!.e}]`);
      else if (m.ok && JSON.stringify(strip(m.v)) !== JSON.stringify(strip(exp[i]!.v))) diffs.push(`値が違う: ${JSON.stringify(t)}`);
    });
    expect(diffs.slice(0, 15)).toEqual([]);
  });
});

}
{

const PY = `
import json,sys,yaml,math
class L(yaml.SafeLoader): pass
# PyYAML は YAML 1.1。1.2 と違う解釈（yes/no・八進数・六十進数・日付・1e3）を避けるため、整数・浮動小数・真偽は 1.2 の規則だけにする
import re
L.yaml_implicit_resolvers={k:[(t,r) for t,r in v if t not in ('tag:yaml.org,2002:timestamp','tag:yaml.org,2002:bool','tag:yaml.org,2002:int','tag:yaml.org,2002:float')] for k,v in L.yaml_implicit_resolvers.items()}
L.add_implicit_resolver('tag:yaml.org,2002:bool', re.compile(r'^(?:true|True|TRUE|false|False|FALSE)$'), list('tTfF'))
L.add_implicit_resolver('tag:yaml.org,2002:int', re.compile(r'^(?:[-+]?[0-9]+|0o[0-7]+|0x[0-9a-fA-F]+)$'), list('-+0123456789'))
L.add_implicit_resolver('tag:yaml.org,2002:float', re.compile(r'^(?:[-+]?(?:\\.[0-9]+|[0-9]+(?:\\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?|[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$'), list('-+0123456789.'))
def cint(self,node):
    v=self.construct_scalar(node)
    return int(v,8) if v.lstrip('+-').startswith('0o') and False else (int(v[2:],8) if v.startswith('0o') else int(v,16) if v.startswith('0x') else int(v))
def cfloat(self,node):
    v=self.construct_scalar(node).lower()
    if v.endswith('.inf'): return float('-inf') if v[0]=='-' else float('inf')
    if v=='.nan': return float('nan')
    return float(v)
L.add_constructor('tag:yaml.org,2002:int',cint)
L.add_constructor('tag:yaml.org,2002:float',cfloat)
def canon(v):
    if isinstance(v,bool) or v is None or isinstance(v,str): return v
    if isinstance(v,int): return v if abs(v)<2**53 else {"$int":str(v)}
    if isinstance(v,float):
        if math.isnan(v): return {"$f":"nan"}
        if math.isinf(v): return {"$f":"inf" if v>0 else "-inf"}
        return v
    if isinstance(v,dict): return {str(k):canon(x) for k,x in v.items()}
    if isinstance(v,list): return [canon(x) for x in v]
    return str(v)
out=[]
for t in json.load(sys.stdin):
    try: out.append({"ok":True,"v":[canon(x) for x in yaml.load_all(t,Loader=L)]})
    except Exception as e: out.append({"ok":False,"e":str(e)[:100]})
print(json.dumps(out))
`;
const oracle = (docs: string[]): { ok: boolean; v?: unknown[]; e?: string }[] | null => {
  const r = spawnSync('python3', ['-I', '-c', PY], { input: JSON.stringify(docs), encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    if (/No module named|ModuleNotFoundError|ImportError/.test(r.stderr)) return null; // 参照実装（tomllib / PyYAML）がない環境では飛ばす
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};
const norm = (v: unknown): unknown => {
  if (typeof v === 'bigint') return { $int: String(v) };
  if (typeof v === 'number') return Number.isNaN(v) ? { $f: 'nan' } : v === Infinity ? { $f: 'inf' } : v === -Infinity ? { $f: '-inf' } : v === 0 ? 0 : v;
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)]));
  return v;
};
const mine = (t: string): { ok: boolean; v?: unknown[]; e?: string } => {
  try { return { ok: true, v: parseYamlAll(t).map(norm) }; } catch (e) { return { ok: false, e: (e as Error).message }; }
};
const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, sortKeys(x)])) : v);
const same = (a: unknown, b: unknown) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));

const VALID = [
  'a: 1\nb: two\nc: [1, 2, 3]\nd: {x: 1, y: [a, b]}\n', '- 1\n- two\n- [3, 4]\n- {k: v}\n- - nested\n  - seq\n', 'key:\n  nested:\n    deep: value\n  list:\n  - a\n  - b\n', 'key:\n  - a\n  - b\nother: x\n',
  '- name: a\n  value: 1\n- name: b\n  value: 2\n', '-\n  a: 1\n-\n  - x\n', 'a: "double \\"quoted\\" \\n \\t \\u00e9 \\x41"\nb: \'single \'\'quoted\'\'\'\nc: plain text here\n', 'a: ~\nb: null\nc: Null\nd:\ne: true\nf: False\n',
  'int: 42\nneg: -17\npos: +3\nhex: 0x1F\noct: 0o17\nflt: 3.14\nexp: 1.5e3\nneg_exp: -2.5E-2\ninf: .inf\nninf: -.inf\nnan: .nan\nbig: 12345678901234567890\n', 'a: |\n  line1\n  line2\nb: >\n  folded\n  text\n\n  para\nc: |-\n  strip\nd: |+\n  keep\n\ne: >-\n  fold strip\nf: last\n',
  'a: |2\n    indented two\n   one\n', '# comment\na: 1 # trailing\n# another\nb: "a # not comment"\nc: x#notcomment\n', 'a: &anchor\n  x: 1\n  y: 2\nb: *anchor\nc:\n  <<: *anchor\n  z: 3\n', 'base: &b {x: 1, y: 2}\nd:\n  <<: *b\n  y: 9\n', 'list: &l [1, 2]\ncopy: *l\n',
  '---\na: 1\n---\nb: 2\n...\n', '--- text\n', '--- |\n  literal\n', 'a: multi\n  line plain\n  scalar\nb: x\n', 'a: "multi\n  line quoted\n\n  with blank"\nb: \'single\n  multi\'\n', '"quoted key": 1\n\'single key\': 2\n',
  'a:\n- 1\n- 2\nb:\n- 3\n', 'a: [\n  1,\n  2,\n  {x: 3}\n]\n', 'a: {\n  x: 1,\n  y: 2\n}\n', '[1, 2, 3]', '{a: 1}', '"just a string"', '42', 'plain scalar', '', '# only comment\n', 'a:\n  b:\n    - c: 1\n      d: 2\n    - e\n', 'a: [a: 1, b: 2]\n', 'a: {x, y: 2}\n', 'a: [ "x,y", \'z]\' ]\n', 'url: http://example.com:8080/path\ntime: 12:30:45\nver: 1.2.3\n', 'a: -\nb: - x\n'.replace('b: - x\n', ''),
  'a: "tab\\there"\nb: "\\/"\nc: "\\0"\n', 'a: 0.5\nb: .5\nc: 5.\nd: 1e3\n', 'a: yes\nb: no\nc: on\nd: off\n', 'empty_list: []\nempty_map: {}\n', 'k: v\n  \n\nk2: v2\n', 'a: 1\n\n\nb: 2\n', 'a:   spaced   \n', "a: 'it''s'\n", 'a: "x" # c\n', 'a: !!str 123\n', '- !!str 5\n- !!str true\n', 'a: &x 1\nb: *x\n', 'a: &x\n- 1\n- 2\nb: *x\n', '- &a x\n- *a\n', 'a: |\n  text\n  # not comment\nb: 1\n', 'a: >\n  one\n   more indented\n  back\n', 'a: >\n\n  leading blank\n', 'a: |\n\n\n  x\n\n\n', 'a:\n  - b\n  -\n    - c\n',
];
const INVALID = ['a: b: c', 'a: [1, 2', 'a: {x: 1', '\ta: 1', 'a: 1\n  b: 2', 'a: 1\n b: 2\nc: 3', '- a\nb: 1', 'a: *nope', 'a: !!python/object:os.system x', 'a: !!binary x', '? a\n: b', 'a: "unterminated', "a: 'unterminated", 'a: 1\na: 2', 'a: @x', 'a: `x', '[a, b', '{a: 1, a: 2}', 'a: |9\n  x', 'a: *', 'a: &', 'a: "\\q"', 'a: "\\x4"'];
describe('YAML（PyYAML と照合）', () => {
  it('正しい文書: 手書きの例 — 値が一致（複数文書も）', () => {
    const exp = oracle(VALID);
    if (!exp) return;
    const diffs: string[] = [];
    VALID.forEach((t, i) => {
      const m = mine(t);
      if (!exp[i]!.ok) return; // PyYAML が受理しない書き方は比べない
      if (!m.ok) diffs.push(`拒否された: ${JSON.stringify(t)} [${m.e}]`);
      else if (!same(m.v, exp[i]!.v)) diffs.push(`値が違う: ${JSON.stringify(t)}\n   自分: ${JSON.stringify(m.v)}\n   PyYAML: ${JSON.stringify(exp[i]!.v)}`);
    });
    expect(diffs).toEqual([]);
  });
  it('正しくない文書は拒否する', () => {
    const bad = INVALID.filter((t) => mine(t).ok);
    expect(bad).toEqual([]);
  });
  it('PyYAML が出力した、ランダムな構造 600 件（ブロック・フロー・各種クォート）の値が一致', () => {
    const gen = `
import json,sys,yaml,random
random.seed(5)
words=['a','b','key','x y','yes','no','null','~','1','1.5','-','a: b','#c','é','日本語','',' lead','trail ','true','0x1f','1e3','a,b','[x]','{y}','multi\\nline','tab\\there','\\"q\\"',"it's",'long '*30]
def rv(d=0):
    t=random.random()
    if d>3 or t<0.5: return random.choice([random.choice(words),random.randint(-5,10**6),random.random()*100,True,False,None,random.choice(words)])
    if t<0.75: return [rv(d+1) for _ in range(random.randint(0,4))]
    return {random.choice(words)+str(i):rv(d+1) for i in range(random.randint(0,4))}
docs=[]
for i in range(600):
    v=rv()
    docs.append(yaml.safe_dump(v,default_flow_style=random.choice([None,False,True]),allow_unicode=random.random()<0.5,width=random.choice([20,80,1000]),sort_keys=False))
print(json.dumps(docs))`;
    const g = spawnSync('python3', ['-I', '-c', gen], { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (g.status !== 0) {
      if (/No module named/.test(g.stderr)) return;
      throw new Error(g.stderr);
    }
    const docs: string[] = JSON.parse(g.stdout);
    const exp = oracle(docs);
    if (!exp) return;
    const diffs: string[] = [];
    docs.forEach((t, i) => {
      if (!exp[i]!.ok || /(^|[\s{,\[])\? /m.test(t)) return; // 複雑なキー（? ）は対象外
      const m = mine(t);
      if (!m.ok) diffs.push(`拒否された: ${JSON.stringify(t)} [${m.e}]`);
      else if (!same(m.v, exp[i]!.v)) diffs.push(`値が違う: ${JSON.stringify(t)}\n   自分: ${JSON.stringify(m.v)}\n   PyYAML: ${JSON.stringify(exp[i]!.v)}`);
    });
    expect(diffs.slice(0, 5)).toEqual([]);
  });
});

describe('YAML ランダムに壊した入力（両方が受理したら値が一致する）', () => {
  it('4000 件', () => {
    let seed = 21;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const chars = ['"', "'", '[', ']', '{', '}', ':', ' ', '#', '\n', ',', '-', '&', '*', '|', '>', '!', '\\', '  ', '? '];
    const docs: string[] = [];
    for (let n = 0; n < 4000; n++) {
      let t = VALID[Math.floor(r() * VALID.length)]!;
      for (let k = 1 + Math.floor(r() * 3); k > 0 && t.length; k--) {
        const p = Math.floor(r() * t.length);
        const op = Math.floor(r() * 3);
        if (op === 0) t = t.slice(0, p) + t.slice(p + 1);
        else if (op === 1) t = t.slice(0, p) + chars[Math.floor(r() * chars.length)] + t.slice(p);
        else t = t.slice(0, p) + chars[Math.floor(r() * chars.length)] + t.slice(p + 1);
      }
      docs.push(t);
    }
    const exp = oracle(docs);
    if (!exp) return;
    const valueDiff: string[] = [];
    docs.forEach((t, i) => {
      const m = mine(t);
      // 受理する範囲の差（片方だけが読める文書）は許容し、両方が読めた文書の値だけを比べる
      if (m.ok && exp[i]!.ok && !same(m.v, exp[i]!.v) && !/(^|[\s{,\[])\? /m.test(t)) valueDiff.push(`${JSON.stringify(t)}\n  自分: ${JSON.stringify(m.v)}\n  Py: ${JSON.stringify(exp[i]!.v)}`);
    });
    expect(valueDiff.slice(0, 3)).toEqual([]);
  });
});

}

describe('安全性と上限（TOML・YAML 共通）', () => {
  it('__proto__ / constructor キーでプロトタイプを汚染しない（TOML・YAML とも）', () => {
    const t = parseToml('"__proto__" = { polluted = true }\n[x]\n"constructor" = 1\n') as Record<string, unknown>;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(t)).toEqual(['__proto__', 'x']);
    expect(Object.getPrototypeOf(t)).toBe(Object.prototype);
    const y = parseYaml('__proto__:\n  polluted: true\nconstructor: 1\nm:\n  <<: {__proto__: {x: 1}}\n') as Record<string, unknown>;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    expect(Object.keys(y)).toContain('__proto__');
    expect(Object.getPrototypeOf(y)).toBe(Object.prototype);
  });
  it('YAML 爆弾（エイリアスの入れ子の展開）は、上限でエラーにして、メモリを使い切らない', () => {
    const lines = ['a: &a [x, x, x, x, x, x, x, x, x]'];
    for (let i = 1; i < 12; i++) lines.push(`${String.fromCharCode(97 + i)}: &${String.fromCharCode(97 + i)} [${Array(9).fill('*' + String.fromCharCode(96 + i)).join(', ')}]`);
    const t = Date.now();
    expect(() => parseYaml(lines.join('\n'))).toThrow(/上限|爆弾/);
    expect(Date.now() - t).toBeLessThan(2000);
    expect(() => parseYaml('a: &a [1, 2]\nb: [*a, *a, *a]\n', { maxNodes: 5 })).toThrow(/上限/);
    expect(parseYaml('a: &a [1, 2]\nb: [*a, *a]\n')).toEqual({ a: [1, 2], b: [[1, 2], [1, 2]] });
  });
  it('エイリアスは複製される（片方を書き換えても、もう片方は変わらない）。未定義のエイリアスはエラー', () => {
    const v = parseYaml('a: &x {k: [1]}\nb: *x\n') as { a: { k: number[] }; b: { k: number[] } };
    v.b.k.push(2);
    expect(v.a.k).toEqual([1]);
    expect(() => parseYaml('b: *nothing')).toThrow(/エイリアス/);
  });
  it('YAML のタグ（オブジェクト生成・コードの実行につながる指定）は拒否。!!str だけ許す', () => {
    for (const t of ['a: !!python/object/apply:os.system ["id"]', 'a: !!js/function "x"', '!ruby/object:Foo {}', 'a: !!binary aGVsbG8=', '- !custom 1', 'a: !<tag:yaml.org,2002:int> "1"']) expect(() => parseYaml(t), t).toThrow(ConfigParseError);
    expect(parseYaml('a: !!str 123')).toEqual({ a: '123' });
  });
  it('深すぎる入れ子・大きすぎる文書・重複キー・タブのインデントを拒否', () => {
    expect(() => parseYaml('['.repeat(200) + ']'.repeat(200))).toThrow(/深すぎ/);
    expect(() => parseYaml(Array.from({ length: 200 }, (_, i) => ' '.repeat(i) + 'a:').join('\n'))).toThrow(/深すぎ/);
    expect(() => parseToml('a = ' + '['.repeat(200) + ']'.repeat(200))).toThrow(/深すぎ/);
    // インライン表の中でも深さを数える（数えないと {a={a=...}} でスタックが溢れる）
    expect(() => parseToml('a = ' + '{b='.repeat(100_000) + '1' + '}'.repeat(100_000))).toThrow(/深すぎ/);
    // ブロック形式のマップの奥に置いたフロー形式も、外側からの深さで数える
    expect(() => parseYaml(Array.from({ length: 60 }, (_, i) => ' '.repeat(i) + 'a:').join('\n') + '\n' + ' '.repeat(60) + '['.repeat(10) + ']'.repeat(10))).toThrow(/深すぎ/);
    expect(() => parseToml('a = 1\n'.repeat(10), { maxLength: 20 })).toThrow(/大きすぎ/);
    expect(() => parseYaml('a: 1\n'.repeat(10), { maxLength: 20 })).toThrow(/大きすぎ/);
    expect(() => parseYaml('a: 1\na: 2')).toThrow(/重複/);
    expect(parseYaml('a: 1\na: 2', { uniqueKeys: false })).toEqual({ a: 2 });
    expect(() => parseYaml('a:\n\tb: 1')).toThrow(/タブ/);
    expect(() => parseYaml('a: [1,')).toThrow(/閉じられ/);
  });
  it('巨大な入力でも時間が伸びない（10 万行）', () => {
    const yaml = Array.from({ length: 100_000 }, (_, i) => `key${i}: value ${i}`).join('\n');
    let t = Date.now();
    expect(Object.keys(parseYaml(yaml) as object)).toHaveLength(100_000);
    expect(Date.now() - t).toBeLessThan(3000);
    const toml = Array.from({ length: 100_000 }, (_, i) => `key${i} = ${i}`).join('\n');
    t = Date.now();
    expect(Object.keys(parseToml(toml))).toHaveLength(100_000);
    expect(Date.now() - t).toBeLessThan(3000);
  });
  it('悪意のある入力で正規表現が暴走しない', () => {
    const t = Date.now();
    for (const doc of ['a: ' + '"' + '\\'.repeat(50_000), 'a: ' + '['.repeat(5000), 'a: ' + 'x'.repeat(100_000) + ':', '- '.repeat(20_000), 'a: ' + '&'.repeat(10_000)]) { try { parseYaml(doc); } catch { /* エラーでよい */ } }
    for (const doc of ['a = "' + '\\'.repeat(50_000), 'a = ' + '1'.repeat(100_000) + 'x', '[' + 'a.'.repeat(20_000), 'a = """' + '"'.repeat(50_000)]) { try { parseToml(doc); } catch { /* エラーでよい */ } }
    expect(Date.now() - t).toBeLessThan(5000);
  });
});

describe('使い方の例（仕様どおりの値）', () => {
  it('YAML: docker-compose・GitHub Actions 風の文書', () => {
    const y = parseYaml(`
# docker-compose
version: "3.8"
services:
  web:
    image: nginx:1.25
    ports:
      - "8080:80"
      - 443:443
    environment:
      - KEY=value
      - DEBUG=false
    command: ["nginx", "-g", "daemon off;"]
    healthcheck:
      test: >-
        curl -f http://localhost
        || exit 1
      interval: 30s
  db:
    image: postgres
    env_file: .env
x-common: &common
  restart: always
  logging: {driver: json-file}
other:
  <<: *common
  restart: "no"
on:
  push:
    branches: [main]
`) as any;
    expect(y.version).toBe('3.8');
    expect(y.services.web.ports).toEqual(['8080:80', '443:443']);
    expect(y.services.web.command).toEqual(['nginx', '-g', 'daemon off;']);
    expect(y.services.web.healthcheck.test).toBe('curl -f http://localhost || exit 1');
    expect(y.other).toEqual({ restart: 'no', logging: { driver: 'json-file' } });
    expect(y.on.push.branches).toEqual(['main']); // YAML 1.2 では on は真偽値ではなく文字列のキー
  });
  it('YAML: 複数文書・エラーの行番号', () => {
    expect(parseYamlAll('a: 1\n---\nb: 2\n---\n- c\n')).toEqual([{ a: 1 }, { b: 2 }, ['c']]);
    expect(parseYamlAll('')).toEqual([]);
    expect(parseYaml('')).toBeNull();
    expect(() => parseYaml('a: 1\n---\nb: 2')).toThrow(/複数の文書/);
    try { parseYaml('a: 1\nb: [1, 2\nc: 3'); } catch (e) { expect((e as ConfigParseError).line).toBeGreaterThan(0); }
    try { parseToml('a = 1\nb = \n'); } catch (e) { expect((e as ConfigParseError).line).toBe(2); }
  });
  it('TOML: Cargo.toml・pyproject.toml 風の文書。大きな整数は bigint、日時は文字列', () => {
    const t = parseToml(`
[package]
name = "demo"
version = "0.1.0"
edition = "2021"
authors = ["A <a@example.com>"]

[dependencies]
serde = { version = "1.0", features = ["derive"] }
tokio = "1"

[[bin]]
name = "a"
path = "src/a.rs"

[[bin]]
name = "b"
path = "src/b.rs"

[profile.release]
opt-level = 3
lto = true
big = 9007199254740993
released = 2026-01-31T09:00:00+09:00
`) as any;
    expect(t.package.name).toBe('demo');
    expect(t.dependencies.serde).toEqual({ version: '1.0', features: ['derive'] });
    expect(t.bin.map((b: { name: string }) => b.name)).toEqual(['a', 'b']);
    expect(t.profile.release).toMatchObject({ 'opt-level': 3, lto: true, big: 9007199254740993n, released: '2026-01-31T09:00:00+09:00' });
  });
});
