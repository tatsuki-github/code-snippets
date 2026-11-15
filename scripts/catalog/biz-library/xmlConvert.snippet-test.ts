import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { jsonToXml, xmlToJson, type XmlJson } from './xmlConvert';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, sortKeys(x)])) : v);

/** lxml で、同じ規則の変換を独立に実装して正解にする。ない環境では null。 */
const oracle = (docs: string[]): any[] | null => {
  const py = `import json,sys
from lxml import etree
XML='http://www.w3.org/XML/1998/namespace'
def q(el):
    return (el.prefix+':' if el.prefix else '')+etree.QName(el).localname
def conv(el, parent_nsmap):
    attrs={}
    local_ns={p:u for p,u in el.nsmap.items() if parent_nsmap.get(p)!=u or p not in parent_nsmap}
    for p,u in local_ns.items(): attrs['@xmlns'+(':'+p if p else '')]=u
    rev={u:p for p,u in el.nsmap.items() if p}
    for k,v in el.attrib.items():
        if k.startswith('{'):
            uri,loc=k[1:].split('}')
            pre='xml' if uri==XML else rev.get(uri)
            attrs['@'+pre+':'+loc]=v
        else: attrs['@'+k]=v
    kids=[c for c in el if isinstance(c.tag,str)]
    text=(el.text or '')+''.join((c.tail or '') for c in el)
    text=text.strip()
    if not attrs and not kids: return text if text!='' else None
    o=dict(attrs)
    order=[];groups={}
    for c in kids:
        k=q(c)
        if k not in groups: groups[k]=[];order.append(k)
        groups[k].append(conv(c,el.nsmap))
    for k in order: o[k]=groups[k] if len(groups[k])>1 else groups[k][0]
    if text!='': o['#text']=text
    return o
out=[]
for d in json.load(sys.stdin):
    try:
        root=etree.fromstring(d.encode('utf8'),etree.XMLParser(resolve_entities=False,no_network=True,remove_comments=True,remove_pis=True))
        out.append({q(root):conv(root,{})})
    except Exception as e:
        out.append({"$error":str(e)[:80]})
print(json.dumps(out,ensure_ascii=False))`;
  const r = spawnSync('python3', ['-I', '-c', py], { input: JSON.stringify(docs), encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    if (/No module named/.test(r.stderr)) return null;
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};

const CORPUS = [
  '<a/>', '<a></a>', '<a>text</a>', '<a>  spaced  </a>', '<a id="1"/>', '<a id="1">t</a>', '<a><b>1</b><b>2</b><c>3</c></a>', '<a><b>1</b></a>', '<a><b><c><d>deep</d></c></b></a>',
  '<a>hello <b>bold</b> tail <c/> end</a>', '<a><![CDATA[<raw & text>]]></a>', '<a>&lt;&amp;&gt;&quot;&apos;&#65;&#x42;</a>', '<?xml version="1.0" encoding="UTF-8"?>\n<!-- c -->\n<a><!-- inner -->x<?pi data?>y</a>',
  '<root xmlns:x="urn:x" xmlns="urn:d"><x:item x:k="1" id="2">v</x:item><item>w</item></root>', '<a xml:lang="ja"><b xml:space="preserve"> x </b></a>', '<a>\n  <b>1</b>\n  <b>2</b>\n</a>', '<a><b/><b/><b>x</b></a>',
  '<order id="A1"><customer>田中</customer><item sku="p1" qty="2">りんご</item><item sku="p2">みかん</item><memo/></order>', '<a b="1" c="2" d=""><e f="3"/></a>', '<a>1</a>', '<a><b a="x"/><b a="y"/></a>',
  '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>t1</title><link href="u1"/></entry><entry><title>t2</title><link href="u2"/></entry></feed>',
  '<a>日本語 😀 𠮷</a>', '<a b="&lt;&amp;&quot;">t</a>', '<a><b>   </b></a>', '<a>\t\n x \r\n</a>',
];
describe('xmlToJson（lxml による独立した実装と照合）', () => {
  it('手書きの 25 文書で、同じ JSON になる（キーの順序は無視）', () => {
    const exp = oracle(CORPUS);
    if (!exp) return;
    CORPUS.forEach((x, i) => expect(sortKeys(xmlToJson(x)), x).toEqual(sortKeys(exp[i])));
  });
  it('ランダムな XML 1500 件（入れ子・繰り返し・属性・混在した本文・名前空間・エンティティ）で一致', () => {
    const r = rng(9);
    const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
    const text = () => pick(['', 'x', 'hello world', ' pad ', '日本語', '1', '0123', 'a&amp;b', '&lt;t&gt;', '<![CDATA[<c>]]>', '😀']);
    const el = (depth: number): string => {
      const name = pick(['a', 'b', 'item', 'x:n', 'n1', 'long-name_2']);
      const attrs = Array.from({ length: Math.floor(r() * 3) }, (_, i) => ` ${pick(['id', 'k', 'x:at', 'xml:lang'])}${i}="${pick(['1', 'v', '', 'a&amp;b'])}"`.replace(/(id|k)\d/, '$1').replace(/x:at\d/, 'x:at').replace(/xml:lang\d/, 'xml:lang'));
      const uniq = [...new Map(attrs.map((a) => [a.trim().split('=')[0], a])).values()].join('');
      let body = text();
      if (depth < 3) for (let i = Math.floor(r() * 4); i > 0; i--) body += el(depth + 1) + (r() < 0.4 ? text() : '');
      return `<${name}${uniq}>${body}</${name}>`;
    };
    const docs = Array.from({ length: 1500 }, () => `<root xmlns:x="urn:x">${el(0)}${r() < 0.5 ? el(0) : ''}</root>`);
    const exp = oracle(docs);
    if (!exp) return;
    let compared = 0;
    docs.forEach((d, i) => {
      if (exp[i].$error) return; // lxml が受け付けない（私の生成が不正）文書は比べない
      compared++;
      expect(sortKeys(xmlToJson(d)), d).toEqual(sortKeys(exp[i]));
    });
    expect(compared).toBeGreaterThan(1000);
  });
});

describe('オプションと安全性', () => {
  it('alwaysArray・emptyValue・attributePrefix・textKey・parseValue（先頭 0 は変換しない）', () => {
    expect(xmlToJson('<a><b>1</b></a>', { alwaysArray: ['b'] })).toEqual({ a: { b: ['1'] } });
    expect(xmlToJson('<a><b/></a>', { emptyValue: '' })).toEqual({ a: { b: '' } });
    expect(xmlToJson('<a id="1">t</a>', { attributePrefix: '_', textKey: '$' })).toEqual({ a: { _id: '1', $: 't' } });
    const parse = (v: string) => (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : v);
    expect(xmlToJson('<a n="5"><b>1.5</b><c>0123</c><d>true</d><e>x</e></a>', { parseValue: parse })).toEqual({ a: { '@n': 5, b: 1.5, c: '0123', d: true, e: 'x' } });
  });
  it('DOCTYPE・ENTITY（XXE・エンティティ展開爆弾）・壊れた XML・深すぎる入れ子・大きすぎる入力を拒否', () => {
    expect(() => xmlToJson('<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>')).toThrow();
    expect(() => xmlToJson('<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]><lolz>&lol2;</lolz>')).toThrow();
    expect(() => xmlToJson('<a><b></a>')).toThrow();
    expect(() => xmlToJson('')).toThrow();
    expect(() => xmlToJson('<a>' + '<b>'.repeat(200) + '</b>'.repeat(200) + '</a>')).toThrow();
    expect(() => xmlToJson('<a>' + 'x'.repeat(1000) + '</a>', { limits: { maxBytes: 100 } })).toThrow();
  });
  it('__proto__ という要素名・属性名でも、プロトタイプを汚染しない。属性と子要素の名前の衝突はエラー', () => {
    const j = xmlToJson('<a><__proto__><polluted>1</polluted></__proto__></a>') as { a: Record<string, unknown> };
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(j.a)).toEqual(['__proto__']);
    expect(Object.getPrototypeOf(j.a)).toBe(Object.prototype);
    expect(() => xmlToJson('<a x="1"><x>2</x></a>', { attributePrefix: '' })).toThrow(/重なって/);
  });
  it('大きな入力でも速い（5 万要素）', () => {
    const xml = '<list>' + Array.from({ length: 50_000 }, (_, i) => `<item id="${i}">v${i}</item>`).join('') + '</list>';
    const t = Date.now();
    const j = xmlToJson(xml, { limits: { maxNodes: 1_000_000, maxBytes: 20_000_000 } }) as { list: { item: unknown[] } };
    expect(j.list.item).toHaveLength(50_000);
    expect(Date.now() - t).toBeLessThan(5000);
  });
});

describe('jsonToXml', () => {
  it('形式: 属性・本文・配列（繰り返し）・null（空要素）・数と真偽値・エスケープ・字下げ・宣言', () => {
    const xml = jsonToXml({ root: { '@v': '1', item: ['a', 'b'], n: 5, ok: true, none: null, note: '<&"\'>', mixed: { '@id': 'x', '#text': 'body' } } }, { declaration: false, indent: 0 });
    expect(xml).toBe('<root v="1"><item>a</item><item>b</item><n>5</n><ok>true</ok><none/><note>&lt;&amp;&quot;&apos;&gt;</note><mixed id="x">body</mixed></root>');
    expect(jsonToXml({ a: { b: 'x' } })).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<a>\n  <b>x</b>\n</a>\n');
    expect(jsonToXml({ a: 'x' }, { declaration: false })).toBe('<a>x</a>\n');
    expect(xmlToJson(jsonToXml({ r: { '@q': '"\'<&>', t: '日本語 😀' } }))).toEqual({ r: { '@q': '"\'<&>', t: '日本語 😀' } });
  });
  it('名前の注入（要素名・属性名）・複数のルート・配列のルート・属性に入れ子の値を拒否。制御文字は取り除く', () => {
    for (const bad of ['a b', 'a><script>', '1a', '', 'a"b', '<a>', 'a/b']) expect(() => jsonToXml({ r: { [bad]: 'x' } }), bad).toThrow(/名前/);
    for (const bad of ['a b', 'x" onload="y']) expect(() => jsonToXml({ r: { ['@' + bad]: 'x' } }), bad).toThrow(/名前/);
    expect(() => jsonToXml({ a: 1, b: 2 } as never)).toThrow(/1 つだけ/);
    expect(() => jsonToXml({ a: ['x', 'y'] })).toThrow(/配列/);
    expect(() => jsonToXml({ a: { '@x': { n: 1 } } })).toThrow(/属性の値/);
    expect(jsonToXml({ a: 'x\u0000y\u0008z' }, { declaration: false, indent: 0 })).not.toMatch(/[\u0000\u0008]/);
    expect(jsonToXml({ a: { '@x': 'v"<' } }, { declaration: false, indent: 0 })).toBe('<a x="v&quot;&lt;"/>');
  });
  it('往復: ランダムな JSON（文字列・null・配列 2 つ以上・入れ子・属性・本文）→ XML → JSON で元に戻る（1500 件）', () => {
    const r = rng(4);
    const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
    const str = () => pick(['a', 'hello world', '日本語', '0123', '<&>', '"q"', 'x\ty', '😀', 'a  b']);
    const node = (d: number): XmlJson => {
      const t = r();
      if (t < 0.35 || d > 3) return t < 0.1 ? null : str();
      const o: Record<string, XmlJson> = {};
      for (let i = Math.floor(r() * 3); i > 0; i--) o['@' + pick(['id', 'k', 'x:a'])] = str();
      for (let i = Math.floor(r() * 4); i > 0; i--) {
        const k = pick(['a', 'b', 'item', 'n:x']);
        o[k] = r() < 0.3 ? Array.from({ length: 2 + Math.floor(r() * 2) }, () => node(d + 1)) : node(d + 1);
      }
      if (r() < 0.3) o['#text'] = str();
      return Object.keys(o).length === 0 ? null : o;
    };
    for (let n = 0; n < 1500; n++) {
      const root = node(0);
      const obj = { root: root === null || typeof root !== 'object' || Array.isArray(root) ? { '#text': 'x' } : root } as { [k: string]: XmlJson };
      // 子要素のうち、配列の中の null / 文字列 / オブジェクトが混在してもよい。xmlns なしの接頭辞 n: は名前として扱う（検証しない）ので、パーサーの名前空間の検査を避ける
      const xml = jsonToXml(obj, { indent: r() < 0.5 ? 0 : 2 }).replace(/<(\/?)n:x/g, '<$1nx').replace(/\bx:a=/g, 'xa=');
      const back = xmlToJson(xml);
      const norm = (v: XmlJson): XmlJson => (Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.replace(/^n:x$/, 'nx').replace(/^@x:a$/, '@xa'), norm(x)])) : v);
      const strip = (v: XmlJson): XmlJson => (typeof v === 'string' ? v.trim() : Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strip(x)])) : v);
      // 属性も子要素もなく本文だけのオブジェクトは、文字列と同じ形（正規形）になる
      const collapse = (v: XmlJson): XmlJson => {
        if (Array.isArray(v)) return v.map(collapse);
        if (v && typeof v === 'object') {
          const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, collapse(x)]));
          return Object.keys(o).length === 1 && '#text' in o ? o['#text']! : o;
        }
        return v;
      };
      expect(sortKeys(back), xml).toEqual(sortKeys(collapse(norm(strip(obj)))));
    }
  });
});
