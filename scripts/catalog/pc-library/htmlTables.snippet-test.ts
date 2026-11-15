import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { decodeEntities, expandTable, extractTables, tableToObjects, type Table } from './htmlTables';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

/** BeautifulSoup + lxml を独立した正解にする。ない環境では null。 */
const oracle = (docs: string[]): any[] | null => {
  const py = `import json,sys,re
from bs4 import BeautifulSoup
def norm(s): return re.sub(r'[ \\t\\n\\r\\f]+',' ',s).strip(' \\n')
def span(v):
    m=re.match(r'\\s*\\+?(\\d+)',v or '')
    return min(1000,max(1,int(m.group(1)))) if m else 1
def depth(t):
    return len([p for p in t.parents if p.name=='table'])
out=[]
for d in json.load(sys.stdin):
    soup=BeautifulSoup(d,'lxml')
    res=[]
    for t in soup.find_all('table'):
        rows=[tr for tr in t.find_all('tr') if tr.find_parent('table') is t]
        cap=t.find('caption')
        res.append({'depth':depth(t),'caption':norm(cap.get_text()) if cap is not None and cap.find_parent('table') is t else None,
          'rows':[[[norm(c.get_text()),c.name=='th',span(c.get('colspan')),span(c.get('rowspan'))] for c in tr.find_all(['td','th'],recursive=False)] for tr in rows]})
    out.append(res)
print(json.dumps(out,ensure_ascii=False))`;
  const r = spawnSync('python3', ['-I', '-c', py], { input: JSON.stringify(docs), encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    if (/No module named/.test(r.stderr)) return null;
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};
const shape = (tables: Table[]) => tables.map((t) => ({ depth: t.depth, caption: t.caption, rows: t.rows.map((r) => r.map((c) => [c.text, c.header, c.colspan, c.rowspan])) }));
const mine = (html: string) => shape(extractTables(html, { blockNewlines: false }));

describe('decodeEntities', () => {
  it('数値・16 進・名前つき・セミコロンなし（一部）・未知はそのまま・不正な値は U+FFFD', () => {
    expect(decodeEntities('&amp;&lt;&gt;&quot;&apos;&#65;&#x42;&#X43;&nbsp;&copy;&yen;&hellip;')).toBe('&<>"\'ABC ©¥…');
    expect(decodeEntities('a &amp b &lt c &unknown; &foo d &#0; &#xD800; &#1114112; &#99999999;')).toBe('a & b < c &unknown; &foo d \ufffd \ufffd \ufffd \ufffd'); // 範囲外の数値は、桁が多くても 1 つの U+FFFD
    expect(decodeEntities('AT&T &T; &; & &#; &#x; 100%')).toBe('AT&T &T; &; & &#; &#x; 100%');
    expect(decodeEntities('&amp;amp;')).toBe('&amp;'); // 二重に展開しない
    expect(decodeEntities('&#128512;')).toBe('😀');
  });
});

describe('extractTables（BeautifulSoup + lxml と照合）', () => {
  const CORPUS = [
    '<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>',
    '<table><tr><th>名前<th>値<tr><td>りんご<td>120<tr><td>みかん<td>80</table>',
    '<table><thead><tr><th>h1</th></tr></thead><tbody><tr><td>x</td></tr></tbody><tfoot><tr><td>f</td></tr></tfoot></table>',
    '<table><caption>表題 <b>太字</b></caption><tr><td>1</table>',
    '<table><tr><td colspan=2>wide<td rowspan="2">tall<tr><td>a<td>b</table>',
    '<table><tr><td>外 <table><tr><td>内1<td>内2</table> 外の続き<td>隣</table>',
    '<table><tr><td>a &amp; b &lt; c &nbsp; &#65; &#x42; &yen;120</td></tr></table>',
    '<table>\n  <tr>\n    <td>\n      spaced   text\n      here\n    </td>\n  </tr>\n</table>',
    '<p>前</p><table><tr><td>t1</table><p>間</p><table><tr><td>t2</table><p>後</p>',
    '<table><tr><td><a href="x">link</a> <i>it</i> <span class="c">sp</span></td></tr></table>',
    '<table><tr><td>x<!-- comment -->y<td><b>bold</b>text</table>',
    '<table><tr><td colspan="2x">garbage<td colspan=" 3">lead<td rowspan=+2>plus</table>',
    '<table><tr><td></td><td> </td><td/><td>x</table>',
    '<TABLE><TR><TD>UPPER</TD></TR></TABLE>',
    '<table><tr><td>日本語 😀 𠮷</td></tr></table>',
    '<table><tr><td>a</td></tr></table><table><tr><td>b</td></tr></table>',
    '<table><tr><td><table><tr><td><table><tr><td>deep</td></tr></table></td></tr></table></td></tr></table>',
    '<table><tr><td title="a>b">x<td data-x=\'y\'>z</table>',
    '<table><tr><td><ul><li>one<li>two</ul><td><p>para1<p>para2</table>',
  ];
  it('手書きの 19 文書（閉じタグの省略・入れ子・結合・実体参照・コメント・大文字）で、同じ表になる', () => {
    const exp = oracle(CORPUS);
    if (!exp) return;
    CORPUS.forEach((h, i) => expect(mine(h), h).toEqual(exp[i]));
  });
  it('ランダムな HTML 2000 件（閉じタグのランダムな省略・入れ子の表・結合・インライン要素・実体・コメント・空白）で一致', () => {
    const r = rng(17);
    const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
    const ws = () => pick(['', '', ' ', '\n', '\n  ', '\t']);
    const inline = () => pick(['plain', 'two words', '&amp;', '&lt;b&gt;', '&nbsp;x', '日本語', '<b>bold</b>', '<a href="u">lnk</a>', '<span> sp </span>', 'a<!-- c -->b', '1,000', '', ' ', '<i>x</i>y', '&#65;&#x42;']);
    const span = () => pick(['', '', '', ' colspan=2', ' colspan="3"', ' rowspan=2', ' rowspan="2" colspan="2"', ' colspan="2x"', ' rowspan=1']);
    const cell = (d: number): string => {
      const tag = pick(['td', 'td', 'th']);
      let body = Array.from({ length: Math.floor(r() * 3) }, inline).join(pick(['', ' ']));
      if (d < 2 && r() < 0.12) body += table(d + 1);
      return `<${tag}${span()}>${body}${r() < 0.5 ? `</${tag}>` : ''}${ws()}`;
    };
    const row = (d: number) => `<tr>${ws()}${Array.from({ length: 1 + Math.floor(r() * 4) }, () => cell(d)).join('')}${r() < 0.5 ? '</tr>' : ''}${ws()}`;
    const table = (d: number): string => {
      const grp = r() < 0.4;
      const rows = Array.from({ length: 1 + Math.floor(r() * 4) }, () => row(d)).join('');
      return `<table>${ws()}${r() < 0.2 ? `<caption>${inline()}</caption>` : ''}${grp ? `<tbody>${rows}${r() < 0.5 ? '</tbody>' : ''}` : rows}${r() < 0.9 ? '</table>' : '</table>'}`;
    };
    const docs = Array.from({ length: 2000 }, () => `<html><body>${r() < 0.5 ? '<p>intro</p>' : ''}${table(0)}${r() < 0.3 ? table(0) : ''}</body></html>`);
    const exp = oracle(docs);
    if (!exp) return;
    const bad: string[] = [];
    docs.forEach((h, i) => {
      const got = JSON.stringify(mine(h));
      if (got !== JSON.stringify(exp[i])) bad.push(`${h}\n  自分: ${got}\n  bs4: ${JSON.stringify(exp[i])}`);
    });
    expect(bad.slice(0, 3)).toEqual([]);
  });
});

describe('本文の整形・安全性', () => {
  it('blockNewlines（既定）: <br>・<p>・<li> の境界は改行、空白は 1 つにまとめる。nbsp は残す', () => {
    const [t] = extractTables('<table><tr><td>a<br>b<p>c</p><ul><li>d<li>e</ul>  f   g&nbsp;&nbsp;h</td></tr></table>');
    expect(t!.rows[0]![0]!.text).toBe('a\nb\nc\nd\ne\nf g  h');
    const [u] = extractTables('<table><tr><td>a<br>b</td></tr></table>', { blockNewlines: false });
    expect(u!.rows[0]![0]!.text).toBe('ab');
  });
  it('script・style・textarea・title の中身はタグとして解釈しない。script の中の </td> や <table> で表が壊れない。コメントの中のタグも無視', () => {
    const html = '<table><tr><td>a<script>document.write("</td><td>evil</td><table>")</script>b</td><td><style>td{}</style>c</td><td><textarea><b>t</b></textarea></td></tr></table><!-- <table><tr><td>hidden</td></tr></table> -->';
    const t = extractTables(html);
    expect(t).toHaveLength(1);
    expect(t[0]!.rows[0]!.map((c) => c.text)).toEqual(['ab', 'c', '<b>t</b>']);
  });
  it('属性: 引用符の中の > 、同じ属性の重複（最初が有効）、__proto__、大文字小文字、実体参照', () => {
    const [t] = extractTables('<table id="t1" ID="t2" __proto__="x"><tr><td title="a>b" data-v=\'&amp;\' class=c  hidden>x</td></tr></table>');
    expect(t!.attrs).toEqual({ id: 't1' });
    expect(Object.getPrototypeOf(t!.attrs)).toBe(Object.prototype);
    expect(t!.rows[0]![0]!.attrs).toEqual({ title: 'a>b', 'data-v': '&', class: 'c', hidden: '' });
  });
  it('tr のないセル・table の外の tr・閉じられていない表・空の入力・タグではない <', () => {
    expect(extractTables('<table><td>a<td>b</table>')[0]!.rows).toHaveLength(1);
    expect(extractTables('<tr><td>x</td></tr>')).toEqual([]);
    expect(extractTables('<table><tr><td>open')[0]!.rows[0]![0]!.text).toBe('open');
    expect(extractTables('')).toEqual([]);
    expect(extractTables('<table><tr><td>1 < 2 and 3 > 2 <3</td></tr></table>')[0]!.rows[0]![0]!.text).toBe('1 < 2 and 3 > 2 <3');
    expect(extractTables('<table><tr><td>a</td></tr></table></table></td></tr>')).toHaveLength(1);
  });
  it('巨大な span・巨大な入力・大量のセルでも、メモリと時間を使い切らない', () => {
    const big = extractTables('<table><tr><td colspan=999999999 rowspan=999999999>x</td></tr></table>')[0]!;
    expect([big.rows[0]![0]!.colspan, big.rows[0]![0]!.rowspan]).toEqual([1000, 1000]);
    expect(() => expandTable(big, { maxCells: 10_000 })).toThrow(/上限/);
    expect(expandTable(big).length).toBe(1); // 既定の上限（100 万セル）までは展開する
    expect(() => extractTables('x'.repeat(100), { maxLength: 50 })).toThrow(/大きすぎ/);
    const t = Date.now();
    const many = '<table>' + '<tr><td>a<td>b<td>c'.repeat(30_000) + '</table>';
    expect(extractTables(many)[0]!.rows).toHaveLength(30_000);
    expect(Date.now() - t).toBeLessThan(3000);
    expect(() => extractTables('<table>' + '<tr><td>a'.repeat(1000), { maxNodes: 100 })).toThrow(/上限/);
    const evil = '<table>'.repeat(20_000) + '<tr><td>' + '<'.repeat(100_000) + 'a';
    const t2 = Date.now();
    try { extractTables(evil); } catch { /* 上限でエラーでもよい */ }
    expect(Date.now() - t2).toBeLessThan(5000);
  });
});

describe('expandTable（結合の展開）', () => {
  it('colspan・rowspan を長方形に展開する。repeat / empty。表の外にはみ出す rowspan は切る', () => {
    const [t] = extractTables('<table><tr><td colspan=2>A<td rowspan=2>B<tr><td>C<td>D</table>', { blockNewlines: false });
    expect(expandTable(t!)).toEqual([['A', 'A', 'B'], ['C', 'D', 'B']]);
    expect(expandTable(t!, { fill: 'empty' })).toEqual([['A', '', 'B'], ['C', 'D', '']]);
    const [u] = extractTables('<table><tr><td rowspan=5>X<td>Y<tr><td>Z</table>');
    expect(expandTable(u!)).toEqual([['X', 'Y'], ['X', 'Z']]);
    const [ragged] = extractTables('<table><tr><td>1<td>2<td>3<tr><td>4</table>');
    expect(expandTable(ragged!)).toEqual([['1', '2', '3'], ['4', '', '']]);
    expect(expandTable({ caption: null, rows: [], depth: 0, attrs: {} })).toEqual([]);
  });
  it('HTML の表モデルを独立に実装した Python と、ランダムな結合の表 500 件で一致', () => {
    const r = rng(23);
    const tables = Array.from({ length: 500 }, () => {
      const html = '<table>' + Array.from({ length: 1 + Math.floor(r() * 5) }, (_, y) => '<tr>' + Array.from({ length: Math.floor(r() * 5) }, (_, x) => `<td${r() < 0.3 ? ` colspan=${1 + Math.floor(r() * 3)}` : ''}${r() < 0.3 ? ` rowspan=${1 + Math.floor(r() * 3)}` : ''}>${y}${x}</td>`).join('') + '</tr>').join('') + '</table>';
      return html;
    });
    const py = `import json,sys,re
from bs4 import BeautifulSoup
out=[]
for d in json.load(sys.stdin):
    t=BeautifulSoup(d,'lxml').find('table')
    rows=t.find_all('tr')
    occupied={}
    grid={}
    for y,tr in enumerate(rows):
        x=0
        for c in tr.find_all(['td','th'],recursive=False):
            while (y,x) in occupied: x+=1
            cs=int(c.get('colspan',1)); rs=int(c.get('rowspan',1))
            for dy in range(rs):
                for dx in range(cs):
                    if y+dy<len(rows):
                        occupied[(y+dy,x+dx)]=True; grid[(y+dy,x+dx)]=c.get_text()
            x+=cs
    w=max([k[1] for k in grid]+[-1])+1
    out.append([[grid.get((y,x),'') for x in range(w)] for y in range(len(rows))])
print(json.dumps(out))`;
    const res = spawnSync('python3', ['-I', '-c', py], { input: JSON.stringify(tables), encoding: 'utf8' });
    if (res.status !== 0) { if (/No module named/.test(res.stderr)) return; throw new Error(res.stderr); }
    const exp = JSON.parse(res.stdout) as string[][][];
    tables.forEach((h, i) => {
      const grid = expandTable(extractTables(h)[0]!);
      // 行ごとの幅は、最大幅にそろえてある（空の行は幅 0 の行になる）
      const w = Math.max(0, ...exp[i]!.map((x) => x.length));
      expect(grid, h).toEqual(exp[i]!.map((row) => Array.from({ length: Math.max(w, 0) }, (_, c) => row[c] ?? '')));
    });
  });
});

describe('tableToObjects', () => {
  it('1 行目を列名に。空・重複の列名は重ならない名前にする。行が足りなければ空文字。複数行のヘッダー', () => {
    expect(tableToObjects([['品名', '価格', '価格', ''], ['a', '1', '2', '3'], ['b', '4']])).toEqual([{ 品名: 'a', 価格: '1', 価格_2: '2', col4: '3' }, { 品名: 'b', 価格: '4', 価格_2: '', col4: '' }]);
    expect(tableToObjects([['区分', '価格'], ['', '税込'], ['x', '1']], { headerRows: 2 })).toEqual([{ 区分: 'x', '価格 税込': '1' }]);
    expect(tableToObjects([])).toEqual([]);
    expect(tableToObjects([['a']])).toEqual([]);
    expect(tableToObjects([['__proto__', 'x'], ['p', '1']]).map((o) => Object.keys(o))).toEqual([['__proto__', 'x']]);
    expect(({} as Record<string, unknown>).p).toBeUndefined();
  });
  it('一連の流れ: HTML → 表 → 展開 → オブジェクト', () => {
    const html = '<table><caption>価格</caption><tr><th>品名<th>価格<th colspan=2>在庫<tr><td>りんご<td>120<td>東京<td>10<tr><td rowspan=2>みかん<td>80<td>東京<td>5<tr><td>85<td>大阪<td>7</table>';
    const [t] = extractTables(html);
    expect(t!.caption).toBe('価格');
    expect(tableToObjects(expandTable(t!))).toEqual([
      { 品名: 'りんご', 価格: '120', 在庫: '東京', 在庫_2: '10' },
      { 品名: 'みかん', 価格: '80', 在庫: '東京', 在庫_2: '5' },
      { 品名: 'みかん', 価格: '85', 在庫: '大阪', 在庫_2: '7' },
    ]);
  });
});
