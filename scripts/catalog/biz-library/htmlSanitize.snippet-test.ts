import { describe, expect, it } from 'vitest';
import { decodeEntities, isSafeUrl, sanitizeHtml, stripTags } from './htmlSanitize';

// よく知られた XSS の入力（OWASP の XSS Filter Evasion Cheat Sheet などの型）
const VECTORS = [
  '<script>alert(1)</script>',
  '<SCRIPT SRC=//evil.test/x.js></SCRIPT>',
  '<img src=x onerror=alert(1)>',
  '<img src="x" onerror="alert(1)">',
  '<IMG """><SCRIPT>alert("XSS")</SCRIPT>">',
  '<a href="javascript:alert(1)">x</a>',
  '<a href="JaVaScRiPt:alert(1)">x</a>',
  '<a href="java\tscript:alert(1)">x</a>',
  '<a href="&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)">x</a>',
  '<a href="&#x6A;avascript&colon;alert(1)">x</a>',
  '<a href="javascript&#58alert(1)">x</a>',
  '<a href=" &#14;  javascript:alert(1)">x</a>',
  '<a href="vbscript:msgbox(1)">x</a>',
  '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>',
  '<svg onload=alert(1)><script>alert(2)</script></svg>',
  '<math><mtext><img src=x onerror=alert(1)></mtext></math>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<body onload=alert(1)>',
  '<div style="background:url(javascript:alert(1))">x</div>',
  '<p onclick="alert(1)">x</p>',
  '<a href="x" onmouseover="alert(1)">x</a>',
  '<<script>alert(1);//<</script>',
  '<scr<script>ipt>alert(1)</script>',
  '<img src=x:alert(1) onerror=eval(src)>',
  '<a title="x" href="javascript:alert(1)" title="y">x</a>',
  "<a title='a\"b' onclick=alert(1)>x</a>",
  '<img src="x" alt="a>b" onerror="alert(1)">',
  '<style>@import "javascript:alert(1)";</style>',
  '<form action="javascript:alert(1)"><input type=submit></form>',
  '<object data="javascript:alert(1)"></object>',
  '<template><img src=x onerror=alert(1)></template>',
  '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
  '<textarea><script>alert(1)</script></textarea>',
  '<a id="cookie" name="cookie">clobber</a>',
  '<!--><script>alert(1)</script>-->',
  '<![CDATA[<script>alert(1)</script>]]>',
];

describe('sanitizeHtml', () => {
  it.each(VECTORS)('危険な入力を無害にする: %s', (v) => {
    const out = sanitizeHtml(v);
    expect(out).not.toMatch(/<\s*(script|iframe|svg|math|object|embed|style|form|body|template|noscript|textarea)/i);
    expect(out).not.toMatch(/\son[a-z]+\s*=/i);
    expect(out).not.toMatch(/(href|src|action)="\s*(javascript|vbscript|data|x):/i);
    expect(out).not.toMatch(/\s(style|id|name)=/i);
    expect(sanitizeHtml(out)).toBe(out); // もう一度通しても変わらない
  });
  it('許可した要素・属性はそのまま、それ以外はタグだけ外して文字を残す', () => {
    expect(sanitizeHtml('<p class="x">こんにちは <b>太字</b> <blink>点滅</blink></p>')).toBe('<p>こんにちは <b>太字</b> 点滅</p>');
    expect(sanitizeHtml('<a href="https://example.com/?a=1&b=2" target="_blank" title="例">リンク</a>')).toBe(
      '<a href="https://example.com/?a=1&amp;b=2" target="_blank" title="例" rel="noopener noreferrer nofollow">リンク</a>',
    );
    expect(sanitizeHtml('<a href="/docs#a" target="_top">x</a>')).toBe('<a href="/docs#a" rel="noopener noreferrer nofollow">x</a>');
    expect(sanitizeHtml('<img src="/a.png" alt="図" width="100" height="10%">')).toBe('<img src="/a.png" alt="図" width="100">');
  });
  it('危険な要素は中身ごと消す', () => {
    expect(sanitizeHtml('前<script>var x = "<b>";</script>後')).toBe('前後');
    expect(sanitizeHtml('前<style>p{color:red}</style>後')).toBe('前後');
    expect(sanitizeHtml('前<script>閉じない')).toBe('前');
  });
  it('閉じ忘れを閉じ、余分な閉じタグを捨て、入れ子の順を直す', () => {
    expect(sanitizeHtml('<ul><li>a<li>b')).toBe('<ul><li>a<li>b</li></li></ul>');
    expect(sanitizeHtml('</p>x</b>')).toBe('x');
    expect(sanitizeHtml('<b><i>x</b>y</i>')).toBe('<b><i>x</i></b>y');
    expect(sanitizeHtml('a<br>b<br/>c<hr>')).toBe('a<br>b<br>c<hr>');
  });
  it('文字は実体参照を解いてからエスケープし直す（二重にエスケープしない）', () => {
    expect(sanitizeHtml('1 &lt; 2 &amp;&amp; 3 > 2 &copy; &unknown; < x')).toBe('1 &lt; 2 &amp;&amp; 3 &gt; 2 © &amp;unknown; &lt; x');
    expect(sanitizeHtml('<p title="&quot;&#39;">x</p>')).toBe('<p title="&quot;&#39;">x</p>');
  });
  it('コメント・DOCTYPE・処理命令を捨てる', () => {
    expect(sanitizeHtml('<!DOCTYPE html><?xml version="1.0"?><!-- c --><p>x</p>')).toBe('<p>x</p>');
  });
  it('data:image は img だけ・指定したときだけ', () => {
    const png = '<img src="data:image/png;base64,iVBORw0KGgo=">';
    expect(sanitizeHtml(png)).toBe('');
    expect(sanitizeHtml(png, { allowDataImages: true })).toBe(png);
    expect(sanitizeHtml('<img src="data:image/svg+xml;base64,PHN2Zz4=">', { allowDataImages: true })).toBe('');
    expect(sanitizeHtml('<a href="data:image/png;base64,iVBORw0KGgo=">x</a>', { allowDataImages: true })).toBe('<a>x</a>');
  });
  it('許可リストを差し替えられる', () => {
    const out = sanitizeHtml('<p class="note">x</p><b>y</b>', { allowed: { p: ['class'] } });
    expect(out).toBe('<p class="note">x</p>y');
    expect(sanitizeHtml('<a href="ftp://x">x</a>', { schemes: ['ftp'] })).toBe('<a href="ftp://x" rel="noopener noreferrer nofollow">x</a>');
  });
  it('maxLength で切っても壊れた HTML にしない', () => {
    const out = sanitizeHtml('<p>' + 'あ'.repeat(50) + '<b>太字</b>' + 'い'.repeat(50) + '</p>', { maxLength: 60 });
    expect(out.length).toBeLessThanOrEqual(70);
    expect(out.startsWith('<p>')).toBe(true);
    expect(out.endsWith('</p>')).toBe(true);
    expect(sanitizeHtml(out)).toBe(out);
  });
});

describe('isSafeUrl / decodeEntities / stripTags', () => {
  it('URL の判定', () => {
    for (const ok of ['https://a.test', 'http://a.test', 'mailto:a@b.test', 'tel:0312345678', '/path', 'rel/path', '#top', '?q=1', '//cdn.test/x'])
      expect(isSafeUrl(ok), ok).toBe(true);
    for (const ng of [
      'javascript:x',
      ' javascript:x',
      'java\nscript:x',
      '\u0000javascript:x',
      'JAVASCRIPT:x',
      'vbscript:x',
      'data:text/html,x',
      'file:///etc/passwd',
      'jav&#x09;ascript:x',
    ])
      expect(isSafeUrl(ng), ng).toBe(false);
    expect(isSafeUrl('//cdn.test/x', { schemes: ['http'] })).toBe(false);
  });
  it('実体参照', () => {
    expect(decodeEntities('&#106;&#x61;&#X76;&colon;&amp;&lt;&#0;&#xD800;&#1114112;')).toBe('jav:&<���');
  });
  it('stripTags は文字だけを返す', () => {
    expect(stripTags('<p>a &amp; <b>b</b></p><script>x</script><br>c &lt;d&gt;')).toBe('a & bc <d>');
  });
});
