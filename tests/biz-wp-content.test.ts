import { describe, expect, it } from 'vitest';
import { buildLinkMap, defaultHandlers, expandShortcodes, findShortcodes, parseAttrs, resolveLink, rewriteInternalLinks, rewritePortableTextLinks } from '../scripts/catalog/biz-library/wpContent';

describe('parseAttrs / findShortcodes', () => {
  it('属性: 二重引用・単一引用・引用なし・位置引数・全角スペース・大文字', () => {
    expect(parseAttrs('ids="1,2" columns=3 size=\'large\' "pos" flag')).toEqual({ attrs: { ids: '1,2', columns: '3', size: 'large' }, positional: ['pos', 'flag'] });
    expect(parseAttrs('ID="9" Class="x"').attrs).toEqual({ id: '9', class: 'x' });
    expect(parseAttrs('')).toEqual({ attrs: {}, positional: [] });
  });
  it('自己完結・囲み・入れ子の別名・エスケープ [[x]]・コード内は検出しない', () => {
    const f = findShortcodes('A [gallery ids="1,2"] B [caption id="a"]<img src="x">説明[/caption] C [[notme]] D <code>[ignored]</code> E [contact-form-7 id=5 title="お問い合わせ"] [1] [編集]');
    expect(f.map((x) => [x.name, x.content])).toEqual([['gallery', null], ['caption', '<img src="x">説明'], ['contact-form-7', null]]);
    expect(f[0]!.attrs.ids).toBe('1,2'); expect(f[2]!.attrs.title).toBe('お問い合わせ');
  });
});

describe('expandShortcodes', () => {
  const ctx = { mediaUrl: (id: number) => (id === 404 ? null : `https://cdn.example.com/m${id}.jpg`) };
  it('caption → 画像ブロック(キャプションつき)。align を引き継ぐ。画像でない中身は展開しない', () => {
    const r = expandShortcodes('[caption id="attachment_1" align="aligncenter" width="300"]<a href="/x"><img src="/a.jpg" alt=""></a> 桜の写真[/caption]');
    expect(r.text).toBe('<!-- wp:image {"align":"center"} --><figure class="wp-block-image aligncenter"><a href="/x"><img src="/a.jpg" alt=""></a><figcaption class="wp-element-caption">桜の写真</figcaption></figure><!-- /wp:image -->');
    expect(r.replaced).toEqual({ caption: 1 });
    expect(expandShortcodes('[caption]ただの文章[/caption]').left).toEqual({ caption: 1 });
  });
  it('gallery は全画像の URL が解決できたときだけ展開(1 枚でも欠けたら元のまま left)。embed・audio・video', () => {
    const g = expandShortcodes('[gallery ids="1,2" columns="2"]', { context: ctx });
    expect(g.text).toContain('<!-- wp:gallery {"ids":[1,2],"columns":2} -->'); expect(g.text).toContain('src="https://cdn.example.com/m2.jpg"');
    expect(expandShortcodes('[gallery ids="1,404"]', { context: ctx })).toMatchObject({ text: '[gallery ids="1,404"]', left: { gallery: 1 } });
    expect(expandShortcodes('[gallery ids="1"]').left).toEqual({ gallery: 1 }); // mediaUrl が無い
    expect(expandShortcodes('[embed]https://www.youtube.com/watch?v=abc[/embed]').text).toContain('<!-- wp:embed {"url":"https://www.youtube.com/watch?v=abc"} -->');
    expect(expandShortcodes('[embed]javascript:alert(1)[/embed]').left).toEqual({ embed: 1 });
    expect(expandShortcodes('[audio src="https://e.com/a.mp3"] [video mp4="https://e.com/v.mp4"]').replaced).toEqual({ audio: 1, video: 1 });
    expect(expandShortcodes('[video src="javascript:x"]').left).toEqual({ video: 1 });
  });
  it('未登録のショートコードはそのまま残して unknown に数える。[[x]] は [x] に。<pre>・<code> の中は触らない。ハンドラーは差し替えられる', () => {
    const r = expandShortcodes('[contact-form-7 id=5] [contact-form-7 id=6] [[escaped]] <pre>[gallery ids="1"]</pre> [my]A[/my]', { context: ctx, handlers: { my: (sc) => `<b>${sc.content}</b>` } });
    expect(r.unknown).toEqual({ 'contact-form-7': 2 });
    expect(r.text).toBe('[contact-form-7 id=5] [contact-form-7 id=6] [escaped] <pre>[gallery ids="1"]</pre> <b>A</b>');
    expect(expandShortcodes('[toString] [constructor]', { handlers: {} }).unknown).toEqual({ tostring: 1, constructor: 1 }); // 継承したプロパティ名でハンドラーを呼ばない
    expect(Object.keys(defaultHandlers).sort()).toEqual(['audio', 'caption', 'embed', 'gallery', 'video']);
  });
});

describe('内部リンクの書き換え', () => {
  const O = 'https://example.com';
  const items = [{ id: 1, type: 'post', status: 'publish', link: `${O}/2026/05/hello/` }, { id: 2, type: 'page', status: 'publish', link: `${O}/%e4%bc%9a%e7%a4%be%e6%a1%88%e5%86%85/` }, { id: 3, type: 'post', status: 'draft', link: `${O}/?p=3` }, { id: 4, type: 'attachment', status: 'inherit', link: `${O}/hello/photo/` }];
  const map = buildLinkMap(items, (i) => (i.type === 'page' ? '/company' : `/posts/p${i.id}`), [O]);
  it('パーマリンク・?p=ID・日本語パス(大文字小文字の違い)・ハッシュつきを新しいパスへ。外部・メール・#・メディアは触らない', () => {
    expect(resolveLink(`${O}/2026/05/hello`, map)).toEqual({ to: '/posts/p1', kind: 'internal' });
    expect(resolveLink(`${O}/?p=1#c`, map)).toEqual({ to: '/posts/p1#c', kind: 'internal' });
    expect(resolveLink(`${O}/?page_id=2`, map).to).toBe('/company');
    expect(resolveLink(`${O}/%E4%BC%9A%E7%A4%BE%E6%A1%88%E5%86%85/`, map).to).toBe('/company');
    expect(resolveLink('/2026/05/hello/', map).to).toBe('/posts/p1'); // 相対パス
    for (const h of ['https://other.com/x', 'mailto:a@b.c', '#top', '', 'tel:0300000000', '//other.com/a']) expect(resolveLink(h, map).kind, h).toBe('external');
    expect(resolveLink(`${O}/wp-content/uploads/2026/a.jpg`, map).kind).toBe('media');
    expect(resolveLink(`${O}/?p=3`, map).kind).toBe('unresolved'); // 下書き
    expect(resolveLink(`${O}/nowhere/`, map).kind).toBe('unresolved');
  });
  it('HTML の a タグの href だけ書き換え、件数・メディア・解決できないリンクを報告。<code> 内は触らない', () => {
    const html = `<p><a href="${O}/2026/05/hello/">記事</a> <a class="x" href='${O}/?p=1'>短縮</a> <a href="${O}/wp-content/uploads/a.pdf">PDF</a> <a href="${O}/gone/">消えた</a> <a href="https://other.com/">外</a> <code><a href="${O}/2026/05/hello/">例</a></code> <img src="${O}/2026/05/hello/"></p>`;
    const r = rewriteInternalLinks(html, map);
    expect(r.html).toContain('<a href="/posts/p1">記事</a>'); expect(r.html).toContain(`<a class="x" href="/posts/p1">短縮</a>`);
    expect(r.html).toContain(`<code><a href="${O}/2026/05/hello/">例</a></code>`); expect(r.html).toContain(`<img src="${O}/2026/05/hello/">`);
    expect(r.report).toEqual({ changed: 2, media: 1, unresolved: [`${O}/gone/`] });
  });
  it('Portable Text の link の mark と画像の link を書き換える。元のデータは変えない', () => {
    const pt = [{ _type: 'block', _key: 'a', children: [{ _type: 'span', text: 'x', marks: ['k1'] }], markDefs: [{ _type: 'link', _key: 'k1', href: `${O}/2026/05/hello/` }, { _type: 'link', _key: 'k2', href: 'https://other.com' }] },
      { _type: 'image', _key: 'i', asset: { _ref: 'r' }, link: `${O}/?p=1` }, { _type: 'columns', columns: [{ content: [{ _type: 'block', markDefs: [{ _type: 'link', href: `${O}/missing/` }] }] }] }];
    const before = JSON.stringify(pt);
    const r = rewritePortableTextLinks(pt as never, map);
    expect(JSON.stringify(pt)).toBe(before);
    const out = r.blocks as typeof pt;
    expect((out[0] as { markDefs: { href: string }[] }).markDefs.map((m) => m.href)).toEqual(['/posts/p1', 'https://other.com']);
    expect((out[1] as { link: string }).link).toBe('/posts/p1');
    expect(r.report).toEqual({ changed: 2, media: 0, unresolved: [`${O}/missing/`] });
    expect(() => rewritePortableTextLinks(JSON.parse('['.repeat(70) + ']'.repeat(70)), map)).toThrow(/深すぎ/);
    const evil = JSON.parse('{"_type":"block","__proto__":{"polluted":1},"markDefs":[]}');
    expect(Object.prototype.hasOwnProperty.call(rewritePortableTextLinks(evil, map).blocks, '__proto__')).toBe(false);
  });
});
