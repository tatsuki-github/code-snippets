import { describe, expect, it } from 'vitest';
import { inlineToHtml, markdownToHtml, parseSlides, renderSlides, SlideError } from './mdSlides';

describe('mdSlides', () => {
  it('ブロック: 見出し・段落・箇条書き（入れ子・番号・チェック）・引用・コード・表', () => {
    expect(markdownToHtml('# 題\n\n本文 1\n本文 2\n\n## 小見出し ##')).toBe('<h1>題</h1>\n<p>本文 1<br>本文 2</p>\n<h2>小見出し</h2>');
    expect(markdownToHtml('- a\n- b\n  - b1\n  - b2\n- c')).toBe('<ul><li>a</li><li>b<ul><li>b1</li><li>b2</li></ul></li><li>c</li></ul>');
    expect(markdownToHtml('1. 一\n2. 二\n\n- [ ] 未\n- [x] 済')).toBe('<ol><li>一</li><li>二</li></ol>\n<ul><li>☐ 未</li><li>☑ 済</li></ul>');
    expect(markdownToHtml('> 引用\n> 続き')).toBe('<blockquote><p>引用<br>続き</p></blockquote>');
    expect(markdownToHtml('```ts\nconst a = "<b>";\n# 見出しではない\n```')).toBe('<pre><code class="language-ts">const a = &quot;&lt;b&gt;&quot;;\n# 見出しではない</code></pre>');
    expect(markdownToHtml('| 名前 | 金額 |\n|---|---:|\n| a \\| b | 100 |\n| c |')).toBe('<table><thead><tr><th>名前</th><th style="text-align:right">金額</th></tr></thead><tbody><tr><td>a | b</td><td style="text-align:right">100</td></tr><tr><td>c</td><td style="text-align:right"></td></tr></tbody></table>');
    expect(markdownToHtml('段落\n- すぐ後の箇条書き')).toBe('<p>段落</p>\n<ul><li>すぐ後の箇条書き</li></ul>');
    expect(markdownToHtml('```\n閉じていない')).toBe('<pre><code>閉じていない</code></pre>');
  });

  it('行内: 強調・コード・リンク・画像', () => {
    expect(inlineToHtml('**太字** と *斜体* と ~~取消~~ と `a*b*c`')).toBe('<strong>太字</strong> と <em>斜体</em> と <del>取消</del> と <code>a*b*c</code>');
    expect(inlineToHtml('[**外部**](https://example.com/a?b=1&c=2) [内部](./x.html) [位置](#3)')).toBe('<a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer"><strong>外部</strong></a> <a href="./x.html">内部</a> <a href="#3">位置</a>');
    expect(inlineToHtml('![図 "1"](img/a.png)')).toBe('<img src="img/a.png" alt="図 &quot;1&quot;">');
    expect(inlineToHtml('2 * 3 * 4 = 24')).toBe('2 * 3 * 4 = 24'); // 掛け算は斜体にしない
  });

  it('HTML の直書きと危険な URL は文字として表示する', () => {
    const html = markdownToHtml('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1)) [y](JAVASCRIPT:alert(1)) [z](data:text/html,x) [w](//evil.example/) [v](/\\\\evil.example/)\n\n![a](javascript:alert(1)) ![b](data:image/svg+xml;base64,PHN2Zz4=) ![c](//evil.example/a.png)');
    expect(html).not.toMatch(/<script|<img|<a /);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('[x](javascript:alert(1))');
    expect(inlineToHtml('![ok](data:image/png;base64,iVBORw0KGgo=)')).toContain('<img src="data:image/png;base64,iVBORw0KGgo="');
    expect(inlineToHtml('[a](https://a.example/?q="x")')).not.toMatch(/href="[^"]*"[^ >]/);
  });

  it('スライドの分割: --- で区切り、コードの中の --- と発表者メモを区別する', () => {
    const slides = parseSlides('# 表紙\n\nNote: 挨拶\n2 行目\n\n---\n\n## 本文\n\n```yaml\na: 1\n---\nb: 2\n```\n\n---\n\n\n---\n見出しなし');
    expect(slides.map((s) => s.heading)).toEqual(['表紙', '本文', null]);
    expect(slides[0]).toMatchObject({ html: '<h1>表紙</h1>', notes: '挨拶\n2 行目' });
    expect(slides[1]!.html).toContain('a: 1\n---\nb: 2');
    expect(parseSlides('\n\n')).toEqual([]);
  });

  it('1 ファイルの HTML: 題名・連番・フッター・印刷設定・発表者メモ', () => {
    const html = renderSlides('# **提案** <b>\n\n---\n\n## 2 枚目\n\n- a\n\nNote: 補足 --> <script>', { footer: '社外秘 <1>', theme: 'dark', accent: '#ff6600' });
    expect(html.startsWith('<!doctype html>\n<html lang="ja">')).toBe(true);
    expect(html).toContain('<title>提案 &lt;b&gt;</title>');
    expect(html.match(/<section class="slide/g)).toHaveLength(2);
    expect(html).toContain('<section class="slide title on" aria-label="1 / 2">');
    expect(html).toContain('<span>社外秘 &lt;1&gt;</span><span>2 / 2</span>');
    expect(html).toContain('@page{size:338.67mm 190.5mm');
    expect(html).toContain('#ff6600');
    expect(html).toContain('<!-- 発表者メモ: 補足 - -&gt; &lt;script&gt; -->');
    expect(html.match(/<script>/g)).toHaveLength(1); // 操作用の 1 つだけ
    expect(html).not.toMatch(/(?:src|href)="https?:/); // 外部のファイルを読み込まない
    expect(renderSlides('# a')).toBe(renderSlides('# a'));
  });

  it('不正な指定は例外', () => {
    expect(() => renderSlides('')).toThrow(SlideError);
    expect(() => renderSlides('# a', { accent: 'red;}</style>' })).toThrow(SlideError);
    expect(() => renderSlides('# a', { lang: 'ja"><script>' })).toThrow(SlideError);
  });
});
