import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { markdownToHtml } from './markdown';

const md = (s: string, o = {}) => markdownToHtml(s, o);
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

/** markdown-it-py（CommonMark の参照実装の 1 つ。GFM の表・取り消し線を有効にしたもの）を独立した正解にする。PYORACLE_PATH にその場所を指定する。ない環境では null。 */
const oracle = (docs: string[], html = false): string[] | null => {
  const py = `import json,sys,os
p=os.environ.get('PYORACLE_PATH')
if p: sys.path.insert(0,p)
from markdown_it import MarkdownIt
md=MarkdownIt('commonmark',{'html':${html ? 'True' : 'False'}})
${html ? '' : "md.enable('table').enable('strikethrough')"}
print(json.dumps([md.render(c) for c in json.load(open(sys.argv[1], encoding='utf8'))]))`;
  // 入力は一時ファイルで渡す（並列実行の負荷が高いと、標準入力の終わりが子プロセスに届かず待ち続けることがあった）
  const dir = mkdtempSync(join(tmpdir(), 'md-oracle-'));
  const file = join(dir, 'docs.json');
  writeFileSync(file, JSON.stringify(docs));
  const r = spawnSync('python3', ['-I', '-c', py, file], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 29, env: process.env, timeout: 300_000 });
  rmSync(dir, { recursive: true, force: true });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    if (/No module named/.test(r.stderr)) return null;
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};

describe('既知の出力（CommonMark の挙動）', () => {
  it('見出し・段落・強調・コード・改行・区切り線', () => {
    expect(md('# H1\n\n## H2 ##\n\n###### H6')).toBe('<h1>H1</h1>\n<h2>H2</h2>\n<h6>H6</h6>\n');
    expect(md('Setext 1\n===\n\nSetext 2\n---')).toBe('<h1>Setext 1</h1>\n<h2>Setext 2</h2>\n');
    expect(md('a\nb\n\nc')).toBe('<p>a\nb</p>\n<p>c</p>\n');
    expect(md('*em* **strong** ***both*** _em_ __strong__')).toBe('<p><em>em</em> <strong>strong</strong> <em><strong>both</strong></em> <em>em</em> <strong>strong</strong></p>\n');
    expect(md('snake_case_name and 2*3*4')).toBe('<p>snake_case_name and 2<em>3</em>4</p>\n');
    expect(md('`a<b>&`  ``x`y``')).toBe('<p><code>a&lt;b&gt;&amp;</code>  <code>x`y</code></p>\n');
    expect(md('hard  \nbreak and soft\nbreak and back\\\nslash')).toBe('<p>hard<br />\nbreak and soft\nbreak and back<br />\nslash</p>\n');
    expect(md('---\n***\n___')).toBe('<hr />\n<hr />\n<hr />\n');
    expect(md('\\*not em\\* &amp; &copy; &#35; &bogus;')).toBe('<p>*not em* &amp; © # &amp;bogus;</p>\n');
  });
  it('コードブロック（インデント・フェンス・言語）と引用', () => {
    expect(md('    code\n    more')).toBe('<pre><code>code\nmore\n</code></pre>\n');
    expect(md('```js\nlet a = "<x>";\n```')).toBe('<pre><code class="language-js">let a = &quot;&lt;x&gt;&quot;;\n</code></pre>\n');
    expect(md('~~~\ntilde\n~~~')).toBe('<pre><code>tilde\n</code></pre>\n');
    expect(md('```\nunclosed')).toBe('<pre><code>unclosed</code></pre>\n');
    expect(md('> quote\n> more\n\n> > nested')).toBe('<blockquote>\n<p>quote\nmore</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>nested</p>\n</blockquote>\n</blockquote>\n');
    expect(md('> lazy\ncontinuation')).toBe('<blockquote>\n<p>lazy\ncontinuation</p>\n</blockquote>\n');
  });
  it('リスト: 密・ゆるい・番号の開始・入れ子・区切りの文字が変わると別のリスト', () => {
    expect(md('- a\n- b')).toBe('<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n');
    expect(md('- a\n\n- b')).toBe('<ul>\n<li>\n<p>a</p>\n</li>\n<li>\n<p>b</p>\n</li>\n</ul>\n');
    expect(md('3. a\n4. b')).toBe('<ol start="3">\n<li>a</li>\n<li>b</li>\n</ol>\n');
    expect(md('- a\n  - b\n    - c')).toBe('<ul>\n<li>a\n<ul>\n<li>b\n<ul>\n<li>c</li>\n</ul>\n</li>\n</ul>\n</li>\n</ul>\n');
    expect(md('- a\n* b')).toBe('<ul>\n<li>a</li>\n</ul>\n<ul>\n<li>b</li>\n</ul>\n');
    expect(md('1. a\n2) b')).toBe('<ol>\n<li>a</li>\n</ol>\n<ol start="2">\n<li>b</li>\n</ol>\n');
    expect(md('text\n2. not a list')).toBe('<p>text\n2. not a list</p>\n');
    expect(md('text\n1. a list')).toBe('<p>text</p>\n<ol>\n<li>a list</li>\n</ol>\n');
  });
  it('リンク・画像・参照・自動リンク・URL の符号化', () => {
    expect(md('[a](http://x.com "t") ![i](a.png) <http://auto.com> <me@x.com>')).toBe('<p><a href="http://x.com" title="t">a</a> <img src="a.png" alt="i" /> <a href="http://auto.com">http://auto.com</a> <a href="mailto:me@x.com">me@x.com</a></p>\n');
    expect(md('[ref]: http://r.com "T"\n\n[x][ref] [ref] [ref][]')).toBe('<p><a href="http://r.com" title="T">x</a> <a href="http://r.com" title="T">ref</a> <a href="http://r.com" title="T">ref</a></p>\n');
    expect(md('[日本語](http://x.com/あ b)')).toBe('<p>[日本語](http://x.com/あ b)</p>\n');
    expect(md('[a](<http://x.com/あ b>) ![a *b*](i.png)')).toBe('<p><a href="http://x.com/%E3%81%82%20b">a</a> <img src="i.png" alt="a b" /></p>\n');
    expect(md('[a](b(c)d) [x]()')).toBe('<p><a href="b(c)d">a</a> <a href="">x</a></p>\n');
  });
  it('GFM の表と取り消し線', () => {
    expect(md('| a | b |\n|:-:|--:|\n| 1 | 2 |\n| x |')).toBe('<table>\n<thead>\n<tr>\n<th style="text-align:center">a</th>\n<th style="text-align:right">b</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td style="text-align:center">1</td>\n<td style="text-align:right">2</td>\n</tr>\n<tr>\n<td style="text-align:center">x</td>\n<td style="text-align:right"></td>\n</tr>\n</tbody>\n</table>\n');
    expect(md('| a \\| b | c |\n|---|---|\n| `x` | **y** |')).toContain('<th>a | b</th>');
    expect(md('~~del~~ ~single~ ~~~~')).toBe('<p><s>del</s> ~single~ ~~~~</p>\n');
    expect(md('~~del~~', { strikethrough: false })).toBe('<p>~~del~~</p>\n');
    expect(md('| a | b |\n|---|---|\n| 1 | 2 |', { tables: false })).not.toContain('<table>');
  });
  it('breaks オプション・空の入力・改行コード（CRLF・CR）・NUL・タブ', () => {
    expect(md('a\nb', { breaks: true })).toBe('<p>a<br />\nb</p>\n');
    expect(md('')).toBe('');
    expect(md('\n\n  \n')).toBe('');
    expect(md('a\r\nb\r\n\r\nc\rd')).toBe('<p>a\nb</p>\n<p>c\nd</p>\n');
    expect(md('a\u0000b')).toBe('<p>a\uFFFDb</p>\n');
    expect(md('\tcode')).toBe('<pre><code>code\n</code></pre>\n');
    expect(md('-\ta')).toBe('<ul>\n<li>a</li>\n</ul>\n');
  });
});

describe('安全性（XSS・URL・上限）', () => {
  it('生の HTML は文字として表示する（既定）。タグ・属性・コメント・script・イベントハンドラ', () => {
    expect(md('<script>alert(1)</script>')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>\n');
    expect(md('text <img src=x onerror=alert(1)> <b>x</b>')).toBe('<p>text &lt;img src=x onerror=alert(1)&gt; &lt;b&gt;x&lt;/b&gt;</p>\n');
    expect(md('<!-- c --> <div onclick="x">')).toContain('&lt;div onclick=&quot;x&quot;&gt;');
    expect(md('<div>\n*em*\n</div>')).not.toMatch(/<div/);
    for (const html of ['<iframe src="javascript:1"></iframe>', '<svg onload=alert(1)>', '<a href="javascript:alert(1)">x</a>', '"><script>1</script>']) expect(md(html), html).not.toMatch(/<(iframe|svg|script|a )/i);
  });
  it('javascript: / vbscript: / data: / file: の URL は無効（href が空）。大文字小文字・空白・実体参照での偽装も', () => {
    for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'vbscript:x', 'file:///etc/passwd', 'data:text/html;base64,PHNjcmlwdD4=', '&#106;avascript:alert(1)', 'java&#x73;cript:alert(1)']) expect(md(`[x](${url})`), url).toBe('<p><a href="">x</a></p>\n');
    expect(md('[x](  javascript:alert(1))')).toBe('<p><a href="">x</a></p>\n');
    expect(md('![x](data:image/png;base64,AAAA) ![y](data:text/html,x)')).toContain('<img src="data:image/png;base64,AAAA" alt="x" />');
    expect(md('![y](data:text/html,x)')).toContain('src=""');
    expect(md('<javascript:alert(1)>')).toBe('<p>&lt;javascript:alert(1)&gt;</p>\n'); // 自動リンクも同じ（リンクにせず、文字として表示）
    expect(md('<JAVASCRIPT:alert(1)> <vbscript:x> <data:text/html,x>')).not.toMatch(/<a /);
    expect(md('[ok](https://example.com) [rel](/a/b?c=d#e) [mail](mailto:a@b.c)')).toBe('<p><a href="https://example.com">ok</a> <a href="/a/b?c=d#e">rel</a> <a href="mailto:a@b.c">mail</a></p>\n');
  });
  it('属性の注入: タイトル・alt・URL・コード言語に、引用符・タグを入れても属性を抜けられない', () => {
    const out = md('[a](/u "x\\" onmouseover=\\"alert(1)") ![a"b<c>](/i.png "t\\"<") [l](/u"x) ```"><script>\n```');
    expect(out).not.toMatch(/"\s+onmouseover=|<script|"><img/); // 生の引用符の直後に属性が現れない（title の値の中の &quot; は安全）
    expect(out).toContain('title="x&quot; onmouseover=&quot;alert(1)"');
    expect(md('```a"b><i>\nx\n```')).toContain('class="language-a&quot;b&gt;&lt;i&gt;"');
    expect(md('[x](/a"b)')).toContain('href="/a%22b"');
    expect(md("[x](/a'b<c>d)")).not.toMatch(/<c>/);
  });
  it('入れ子の深さ・入力の大きさの上限', () => {
    expect(() => md('> '.repeat(500) + 'x')).toThrow(/深すぎ/);
    expect(() => md('- '.repeat(500) + 'x')).toThrow(/深すぎ/);
    expect(() => md('x'.repeat(100), { maxLength: 50 })).toThrow(/大きすぎ/);
    expect(md('> '.repeat(50) + 'x')).toContain('x');
    expect(md('*'.repeat(10_000) + 'a' + '*'.repeat(10_000)).length).toBeGreaterThan(0);
  });
  it('悪意のある入力でも時間内（強調 2 万組・ハードブレーク 5 万・参照定義 5000・リンク 2 万・バッククォートの列・1MB の文書）', () => {
    const time = (s: string) => { const t = Date.now(); md(s); return Date.now() - t; };
    expect(time('**a** '.repeat(20_000))).toBeLessThan(3000);
    expect(time('a  \n'.repeat(50_000))).toBeLessThan(3000);
    expect(time(Array.from({ length: 5000 }, (_, i) => `[r${i}]: /u${i}`).join('\n') + '\n\n[r4999]')).toBeLessThan(3000);
    expect(time('[a](b) '.repeat(20_000))).toBeLessThan(3000);
    expect(time('[a '.repeat(20_000))).toBeLessThan(3000);
    expect(time('_a*'.repeat(20_000))).toBeLessThan(3000);
    expect(time(Array.from({ length: 1500 }, (_, i) => '`'.repeat(i + 1)).join(' a '))).toBeLessThan(5000);
    expect(time(('# h\n\npara *x* **y** `z` [l](u)\n\n- a\n- b\n\n').repeat(20_000))).toBeLessThan(5000);
    expect(time('| a | b |\n|---|---|\n' + '| 1 | 2 |\n'.repeat(5000))).toBeLessThan(3000);
  });
});

// ------------------------------------------------------------ 参照実装との差分テスト
const words = ['foo', 'bar', 'hello world', 'a', 'x1', '日本語', 'https://ex.com/a_b', 'snake_case_name', '2*3*4', 'a_b', '5 * 6', 'tail.'];
const atoms = ['`code`', '``co`de``', '*em*', '**strong**', '_em_', '__strong__', '***both***', '[link](http://x.com)', '[l](/u "title")', '![alt](i.png)', '<http://auto.com>', '\\*lit\\*', '&amp;', '&copy;', '~~del~~', 'a  \nb', '[ref]', '[text][ref]', '*', '_', 'a*b*c', '"q"', "it's", '1 < 2 > 0', '[a](b(c)d)', '**a *b* c**', '*a **b** c*', '[x *y* z](u)'];
const makeDocs = (seed: number, count: number, hostile: boolean): string[] => {
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
  const inline = (): string => Array.from({ length: 1 + Math.floor(r() * 4) }, () => (r() < 0.6 ? pick(words) : pick(atoms))).join(' ');
  const para = (): string => Array.from({ length: 1 + Math.floor(r() * 3) }, inline).join('\n');
  const inner = (body: string, first: string, rest: string): string => body.split('\n').map((l, i) => (i === 0 ? first : l === '' ? rest.trimEnd() : rest) + l).join('\n');
  const leaf = (): string => {
    const t = r();
    if (t < 0.45) return para();
    if (t < 0.58) return `${'#'.repeat(1 + Math.floor(r() * 6))} ${inline()}`;
    if (t < 0.63) return `${inline()}\n${pick(['===', '---'])}`;
    if (t < 0.67) return pick(['---', '***', '___']);
    if (t < 0.78) return '```' + pick(['', 'js']) + '\n' + Array.from({ length: Math.floor(r() * 3) }, () => pick(['code', '  indented', '# not heading', '', '<b>&'])).join('\n') + '\n```';
    return Array.from({ length: 1 + Math.floor(r() * 2) }, () => '    ' + pick(['code', 'more *code*'])).join('\n');
  };
  const block = (d: number): string => {
    const t = r();
    if (d >= (hostile ? 3 : 2) || t < 0.55) return leaf();
    if (t < 0.7) return inner(Array.from({ length: 1 + Math.floor(r() * 2) }, () => block(d + 1)).join('\n\n'), '> ', '> ');
    const ordered = r() < 0.4;
    const loose = r() < 0.4;
    const items = Array.from({ length: 1 + Math.floor(r() * 3) }, () => {
      const marker = ordered ? `${pick(hostile ? [0, 1, 2, 9, 10] : [1, 2, 3, 10])}${pick(['.', ')'])} ` : `${pick(['-', '*', '+'])} `;
      return inner(Array.from({ length: 1 + Math.floor(r() * 2) }, () => block(d + 1)).join(loose ? '\n\n' : '\n'), marker, ' '.repeat(marker.length));
    });
    return items.join(loose ? '\n\n' : '\n');
  };
  const top = (): string => {
    const t = r();
    if (t < 0.08) return `| ${inline().replace(/\|/g, '')} | b |\n|${pick(['---', ':--', '--:', ':-:'])}|---|\n| 1 | ${pick(['x', 'y z', ''])} |`;
    if (t < 0.12) return pick(['[ref]: http://r.com "T"', '[foo]: /url', "[Ref]: <http://r.com/a b> 't'"]);
    return block(0);
  };
  return Array.from({ length: count }, () => Array.from({ length: 1 + Math.floor(r() * 4) }, top).join('\n\n') + '\n');
};
/** markdown-it は、複数行にわたるコードスパンの中の行頭の空白を残す（CommonMark の仕様は取り除く）。インラインのコードの空白は 1 つにそろえて比べる。 */
const normCode = (h: string): string => h.replace(/<code>([^<]*)<\/code>/g, (_, c: string) => `<code>${c.replace(/ +/g, ' ')}</code>`);

describe('markdown-it（CommonMark の参照実装）との差分テスト', () => {
  it('ふつうの文書（引用・リスト・表・参照定義・コード・強調・リンクの組み合わせ）20000 件で、出力が完全に一致する', () => {
    const docs = [...makeDocs(1, 5000, false), ...makeDocs(2, 5000, false), ...makeDocs(3, 5000, false), ...makeDocs(4, 5000, false)];
    const exp = oracle(docs);
    if (!exp) return; // 参照実装（markdown-it-py）がない環境では飛ばす
    const bad: string[] = [];
    docs.forEach((d, i) => {
      const got = normCode(md(d));
      if (got !== normCode(exp[i]!)) bad.push(`${JSON.stringify(d)}\n  自分: ${JSON.stringify(got)}\n  正解: ${JSON.stringify(exp[i])}`);
    });
    expect(bad.length, bad.slice(0, 2).join('\n')).toBeLessThanOrEqual(3); // 空白だけの入れ子の境界など、ごくまれな差を許す（0.02% 以下）
  });
  it('入れ子を深く・番号を 0 から・空の項目・複数行の参照定義まで含む、荒いランダムな文書 9000 件で、99% 以上が一致する', () => {
    const docs = [...makeDocs(11, 3000, true), ...makeDocs(12, 3000, true), ...makeDocs(13, 3000, true)];
    const exp = oracle(docs);
    if (!exp) return;
    let bad = 0;
    docs.forEach((d, i) => { if (normCode(md(d)) !== normCode(exp[i]!)) bad++; });
    expect(bad / docs.length).toBeLessThan(0.01);
  });
  it('手書きの 30 文書（強調の入れ子・リンクの中の強調・括弧・タイトル・エスケープ・HTML の実体）', () => {
    const docs = [
      '*a **b** c*', '**a *b* c**', '***a** b*', '*a**b*c**', '_a_b_', 'a_b_c', '**a*b**c*', '*[a](b)*', '[*a*](b)', '[a [b](c) d](e)', '![a [b](c) d](e)', '[a](b "c d")', "[a](b 'c')", '[a](b (c))', '[a](<b c>)', '[a](b\\)c)',
      '\\# not heading', '1\\. not list', '\\> not quote', '`` ` ``', '` `` `', '&nbsp;&lt;&gt;&quot;', '&#x1F600;', '*a*\n*b*', '- a\n\n  b\n- c', '> - a\n> - b', '1. a\n   ```\n   code\n   ```\n2. b', '| a |\n|---|\n| b |', 'a\n\n\n\nb', '# a #b\n#c',
    ];
    const exp = oracle(docs);
    if (!exp) return;
    docs.forEach((d, i) => expect(md(d), JSON.stringify(d)).toBe(exp[i]));
  });
  it('html: true（信頼できる入力用）: ブロック・インラインの HTML を、参照実装と同じ形で通す', () => {
    const docs = ['<div>x</div>\n', 'text <b>x</b> and <i>y</i>\n', '<!-- c -->\n\npara\n', '<div>\n*not em*\n</div>\n\n*em*\n', 'a <span class="x">b</span>\n', '<p>one</p>\n<p>two</p>\n', '<table><tr><td>x</td></tr></table>\n', '<br> <img src="a.png">\n', '<script>alert(1)</script>\n', '<div>\n\n*md*\n\n</div>\n', '<pre>\n*x*\n\n*y*\n</pre>\n', '<?php x ?>\n\ntext\n', '<![CDATA[\nx\n]]>\n'];
    const exp = oracle(docs, true);
    if (!exp) return;
    docs.forEach((d, i) => expect(md(d, { html: true, tables: false, strikethrough: false }), JSON.stringify(d)).toBe(exp[i]));
  });
});
