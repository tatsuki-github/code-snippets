import { describe, expect, it } from 'vitest';
import { isSerialized, parseWxr, phpUnserialize, rewriteWxrContent } from '../scripts/catalog/biz-library/wxrParse';

const wxr = (items: string, extra = '') => `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:wp="http://wordpress.org/export/1.2/">
<channel><title>テストブログ &amp; 日記</title><link>https://example.com</link><description>説明</description><language>ja</language>
<wp:wxr_version>1.2</wp:wxr_version><wp:base_site_url>https://example.com</wp:base_site_url><wp:base_blog_url>https://example.com</wp:base_blog_url>
<wp:author><wp:author_id>1</wp:author_id><wp:author_login><![CDATA[admin]]></wp:author_login><wp:author_email><![CDATA[a@example.com]]></wp:author_email><wp:author_display_name><![CDATA[管理者]]></wp:author_display_name></wp:author>
<wp:category><wp:term_id>3</wp:term_id><wp:category_nicename><![CDATA[news]]></wp:category_nicename><wp:category_parent><![CDATA[]]></wp:category_parent><wp:cat_name><![CDATA[お知らせ]]></wp:cat_name></wp:category>
<wp:tag><wp:term_id>4</wp:term_id><wp:tag_slug><![CDATA[wp]]></wp:tag_slug><wp:tag_name><![CDATA[WordPress]]></wp:tag_name></wp:tag>
<wp:term><wp:term_id>5</wp:term_id><wp:term_taxonomy><![CDATA[genre]]></wp:term_taxonomy><wp:term_slug><![CDATA[jazz]]></wp:term_slug><wp:term_parent><![CDATA[]]></wp:term_parent><wp:term_name><![CDATA[ジャズ]]></wp:term_name></wp:term>
${items}${extra}</channel></rss>`;
const item = (o: { id: number; type?: string; status?: string; slug?: string; gmt?: string; title?: string; content?: string; meta?: string; cats?: string; extra?: string }) => `<item><title>${o.title ?? 'T'}</title><link>https://example.com/p${o.id}/</link><guid isPermaLink="false">https://example.com/?p=${o.id}</guid>
<dc:creator><![CDATA[admin]]></dc:creator><content:encoded><![CDATA[${o.content ?? ''}]]></content:encoded><excerpt:encoded><![CDATA[]]></excerpt:encoded>
<wp:post_id>${o.id}</wp:post_id><wp:post_date><![CDATA[2026-05-01 09:00:00]]></wp:post_date><wp:post_date_gmt><![CDATA[${o.gmt ?? '2026-05-01 00:00:00'}]]></wp:post_date_gmt>
<wp:post_name><![CDATA[${o.slug ?? 'p' + o.id}]]></wp:post_name><wp:status><![CDATA[${o.status ?? 'publish'}]]></wp:status><wp:post_parent>0</wp:post_parent><wp:menu_order>0</wp:menu_order><wp:post_type><![CDATA[${o.type ?? 'post'}]]></wp:post_type><wp:post_password><![CDATA[]]></wp:post_password><wp:is_sticky>0</wp:is_sticky>
${o.cats ?? ''}${o.meta ?? ''}${o.extra ?? ''}</item>`;
const meta = (k: string, v: string) => `<wp:postmeta><wp:meta_key><![CDATA[${k}]]></wp:meta_key><wp:meta_value><![CDATA[${v}]]></wp:meta_value></wp:postmeta>`;

describe('parseWxr', () => {
  it('サイト・投稿者・用語(カテゴリ・タグ・独自タクソノミー)を読む。実体参照と CDATA を展開', () => {
    const r = parseWxr(wxr(''));
    expect(r.version).toBe('1.2');
    expect(r.site).toMatchObject({ title: 'テストブログ & 日記', link: 'https://example.com', language: 'ja', baseBlogUrl: 'https://example.com' });
    expect(r.authors).toEqual([{ id: 1, login: 'admin', email: 'a@example.com', displayName: '管理者' }]);
    expect(r.terms.map((t) => [t.taxonomy, t.slug, t.name])).toEqual([['category', 'news', 'お知らせ'], ['post_tag', 'wp', 'WordPress'], ['genre', 'jazz', 'ジャズ']]);
  });
  it('投稿: 日付(GMT は UTC の ISO、0000-00-00 は null)・スラッグ・用語・添付 URL・コメント・重複メタ', () => {
    const r = parseWxr(wxr(
      item({ id: 10, slug: '%e6%97%a5%e8%a8%98', cats: '<category domain="category" nicename="news"><![CDATA[お知らせ]]></category><category domain="post_tag" nicename="wp"><![CDATA[WordPress]]></category>', meta: meta('_thumbnail_id', '11') + meta('k', 'a') + meta('k', 'b'), extra: '<wp:comment><wp:comment_id>1</wp:comment_id><wp:comment_author><![CDATA[太郎]]></wp:comment_author><wp:comment_author_email><![CDATA[t@example.com]]></wp:comment_author_email><wp:comment_author_url></wp:comment_author_url><wp:comment_date_gmt><![CDATA[2026-05-02 00:00:00]]></wp:comment_date_gmt><wp:comment_content><![CDATA[良い記事]]></wp:comment_content><wp:comment_approved><![CDATA[1]]></wp:comment_approved><wp:comment_type><![CDATA[]]></wp:comment_type><wp:comment_parent>0</wp:comment_parent><wp:comment_user_id>0</wp:comment_user_id></wp:comment>' }) +
      item({ id: 11, type: 'attachment', status: 'inherit', gmt: '0000-00-00 00:00:00', extra: '<wp:attachment_url><![CDATA[https://example.com/wp-content/uploads/2026/05/a.jpg]]></wp:attachment_url>' }),
    ));
    const [p, a] = r.items as [typeof r.items[0], typeof r.items[0]];
    expect(p).toMatchObject({ id: 10, type: 'post', status: 'publish', slug: '%e6%97%a5%e8%a8%98', dateGmt: '2026-05-01T00:00:00Z', localDate: '2026-05-01 09:00:00', author: 'admin' });
    expect(p.terms).toEqual([{ domain: 'category', slug: 'news', name: 'お知らせ' }, { domain: 'post_tag', slug: 'wp', name: 'WordPress' }]);
    expect(p.meta._thumbnail_id).toBe('11'); expect(p.meta.k).toBe('a'); expect(p.metaAll.filter(([k]) => k === 'k').map(([, v]) => v)).toEqual(['a', 'b']);
    expect(p.comments[0]).toMatchObject({ author: '太郎', content: '良い記事', approved: '1', dateGmt: '2026-05-02T00:00:00Z' });
    expect(a).toMatchObject({ type: 'attachment', dateGmt: null, attachmentUrl: 'https://example.com/wp-content/uploads/2026/05/a.jpg' });
  });
  it('PHP のシリアライズ値(ACF のリピーターなど)は展開し、壊れた値は文字列のまま warnings に残す', () => {
    const rep = 'a:2:{i:0;a:2:{s:5:"label";s:9:"名前";s:5:"value";s:3:"abc";}i:1;a:2:{s:5:"label";s:3:"ID";s:5:"value";i:42;}}'; // 名前 = 6 バイト... 下で長さを確認
    const good = 'a:1:{s:3:"key";s:6:"日本";}';
    const r = parseWxr(wxr(item({ id: 1, meta: meta('good', good) + meta('bad', 'a:1:{s:3:"x";s:99:"short";}') + meta('plain', 'こんにちは') + meta('rep', rep) })));
    expect(r.items[0]!.meta.good).toEqual({ key: '日本' });
    expect(r.items[0]!.meta.bad).toBe('a:1:{s:3:"x";s:99:"short";}');
    expect(r.items[0]!.meta.plain).toBe('こんにちは');
    expect(r.warnings.some((w) => w.includes('bad'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('rep'))).toBe(true); // "名前" は 6 バイトなので s:9 は不正 → 文字列のまま
  });
  it('WXR でない・閉じていない・実体宣言つきの XML は例外', () => {
    expect(() => parseWxr('<html></html>')).toThrow(/WXR ではありません/);
    expect(() => parseWxr('<rss><channel><item></channel></rss>')).toThrow(/対応していません/);
    expect(() => parseWxr('<rss><channel>')).toThrow(/途中で終わって/);
    expect(() => parseWxr('<!DOCTYPE x [<!ENTITY a "aaaa">]><rss><channel></channel></rss>')).toThrow(/実体宣言/);
    expect(() => parseWxr('<rss>' + '<a>'.repeat(70))).toThrow(/深すぎ/);
  });
  it('投稿が 0 件でも読める。不正な日付形式は null', () => {
    expect(parseWxr(wxr('')).items).toEqual([]);
    expect(parseWxr(wxr(item({ id: 1, gmt: '2026/05/01' }))).items[0]!.dateGmt).toBeNull();
  });
});

describe('phpUnserialize', () => {
  it('スカラー・配列(連番は配列、それ以外はオブジェクト)・オブジェクト・バイト数での文字列', () => {
    expect(phpUnserialize('N;')).toBeNull();
    expect(phpUnserialize('b:1;')).toBe(true); expect(phpUnserialize('i:-5;')).toBe(-5); expect(phpUnserialize('d:1.5;')).toBe(1.5);
    expect(phpUnserialize('s:6:"日本";')).toBe('日本');
    expect(phpUnserialize('a:2:{i:0;s:1:"a";i:1;s:1:"b";}')).toEqual(['a', 'b']);
    expect(phpUnserialize('a:2:{s:1:"x";i:1;s:1:"y";a:0:{}}')).toEqual({ x: 1, y: [] });
    expect(phpUnserialize('a:1:{i:5;s:1:"a";}')).toEqual({ '5': 'a' });
    expect(phpUnserialize('O:8:"stdClass":1:{s:1:"a";i:1;}')).toEqual({ __class: 'stdClass', a: 1 });
    expect(isSerialized('a:0:{}')).toBe(true); expect(isSerialized('hello')).toBe(false); expect(isSerialized('N;')).toBe(true);
  });
  it('不正な入力は SyntaxError。入れ子・要素数の上限。__proto__ キーでプロトタイプを汚さない', () => {
    for (const bad of ['', 'x:1;', 's:5:"ab";', 'a:1:{i:0;i:1;', 'i:abc;', 'a:2:{i:0;i:1;}', 'a:-1:{}']) expect(() => phpUnserialize(bad), bad).toThrow(SyntaxError);
    expect(() => phpUnserialize('a:1:{i:0;'.repeat(40) + 'N;' + '}'.repeat(40))).toThrow(/深すぎ/);
    expect(() => phpUnserialize('a:999999:{}', { maxItems: 100 })).toThrow(/要素数/);
    const o = phpUnserialize('a:1:{s:9:"__proto__";a:1:{s:1:"x";i:1;}}') as Record<string, unknown>;
    expect(({} as Record<string, unknown>).x).toBeUndefined(); expect(Object.keys(o)).toEqual([]);
  });
});

describe('rewriteWxrContent', () => {
  const doc = wxr(item({ id: 1, content: '<p>元の本文 1</p>', slug: 's1' }) + item({ id: 2, content: '<p>元の本文 2</p>', slug: 's2', meta: meta('k', 'v') }));
  it('指定した投稿の本文だけを差し替え、他の部分は 1 文字も変えない。差し替え後も parseWxr で読める', () => {
    const r = rewriteWxrContent(doc, new Map([[2, '<p>新しい本文 & "引用"</p>']]));
    expect(r.replaced).toBe(1);
    const parsed = parseWxr(r.xml);
    expect(parsed.items.map((i) => i.content)).toEqual(['<p>元の本文 1</p>', '<p>新しい本文 & "引用"</p>']);
    expect(parsed.items[1]!.meta.k).toBe('v');
    expect(r.xml.replace(/<content:encoded><!\[CDATA\[<p>新しい本文 & "引用"<\/p>\]\]><\/content:encoded>/, '<content:encoded><![CDATA[<p>元の本文 2</p>]]></content:encoded>')).toBe(doc);
  });
  it('本文に ]]> を含んでも壊れない。存在しない ID・空の置換表は何も変えない', () => {
    const r = rewriteWxrContent(doc, new Map([[1, 'a]]>b']]));
    expect(parseWxr(r.xml).items[0]!.content).toBe('a]]>b');
    expect(rewriteWxrContent(doc, new Map([[99, 'x']]))).toEqual({ xml: doc, replaced: 0 });
    expect(rewriteWxrContent(doc, new Map())).toEqual({ xml: doc, replaced: 0 });
  });
  it('$& などの置換パターンを本文に含んでも、そのまま入る', () => {
    expect(parseWxr(rewriteWxrContent(doc, new Map([[1, "price $& $1 $' $$"]])).xml).items[0]!.content).toBe("price $& $1 $' $$");
  });
});
