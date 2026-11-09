import { describe, expect, it } from 'vitest';
import { auditToMarkdown, auditWxr } from '../scripts/catalog/biz-library/wpMigrationAudit';
import { parseWxr, type WxrItem } from '../scripts/catalog/biz-library/wxrParse';

const base = (o: Partial<WxrItem> & { id: number }): WxrItem => ({ type: 'post', status: 'publish', title: 't', link: `https://blog.example.com/p${o.id}/`, guid: '', slug: `p${o.id}`, dateGmt: '2026-05-01T00:00:00Z', localDate: '2026-05-01 09:00:00', content: '', excerpt: '', parentId: 0, menuOrder: 0, author: 'admin', sticky: false, hasPassword: false, commentStatus: 'open', terms: [], meta: {}, metaAll: [], attachmentUrl: null, comments: [], ...o });
const wxr = (items: WxrItem[], terms: { taxonomy: string; slug: string }[] = []) => ({ version: '1.2', site: { title: 'ブログ', link: 'https://blog.example.com', description: '', baseSiteUrl: 'https://blog.example.com', baseBlogUrl: 'https://blog.example.com', language: 'ja' }, authors: [{ id: 1, login: 'admin', email: '', displayName: '' }], terms: terms.map((t, i) => ({ ...t, id: i, name: t.slug, parent: '', description: '' })), items, warnings: [] });
const codes = (a: ReturnType<typeof auditWxr>) => a.risks.map((r) => r.code);
const risk = (a: ReturnType<typeof auditWxr>, code: string) => a.risks.find((r) => r.code === code);

describe('auditWxr', () => {
  it('件数(投稿タイプ × ステータス)・コメント・メニュー・再利用ブロック・パスワード', () => {
    const a = auditWxr(wxr([base({ id: 1 }), base({ id: 2, status: 'draft' }), base({ id: 3, type: 'page' }), base({ id: 4, type: 'nav_menu_item', status: 'publish' }), base({ id: 5, type: 'wp_block' }), base({ id: 6, hasPassword: true, comments: [{ id: 1, author: '', email: '', url: '', dateGmt: null, content: '', approved: '1', parentId: 0, type: '', userId: 0 }, { id: 2, author: '', email: '', url: '', dateGmt: null, content: '', approved: 'spam', parentId: 0, type: '', userId: 0 }] })]));
    expect(a.counts).toEqual({ post: { publish: 2, draft: 1 }, page: { publish: 1 }, nav_menu_item: { publish: 1 }, wp_block: { publish: 1 } });
    expect(a.other).toMatchObject({ menuItems: 1, reusableBlocks: 1, passwordProtected: 1, comments: { total: 2, approved: 1, spam: 1 } });
    expect(codes(a)).toEqual(expect.arrayContaining(['menus', 'comments', 'password', 'reusable_blocks']));
  });
  it('ショートコード: 展開できるもの(caption)とできないもの(contact-form-7)を分ける。コード内・エスケープは数えない', () => {
    const a = auditWxr(wxr([base({ id: 1, content: '[caption id="a"]<img src="x">説明[/caption] [contact-form-7 id=5] [contact-form-7 id=6] [[no]] <code>[code]</code>' }), base({ id: 2, content: '[contact-form-7 id=7]' })]));
    expect(a.shortcodes).toEqual([{ name: 'contact-form-7', count: 3, posts: 2, handled: false }, { name: 'caption', count: 1, posts: 1, handled: true }]);
    expect(risk(a, 'shortcodes_unhandled')!.count).toBe(3); expect(risk(a, 'shortcodes_unhandled')!.message).toContain('[contact-form-7]×3');
    expect(risk(a, 'shortcodes_handled')!.level).toBe('low');
  });
  it('ブロック: 自己完結の動的ブロック(latest-posts)とプラグインのブロック(acf/hero)。静的ブロックは数えない。ブロック/クラシックの内訳', () => {
    const a = auditWxr(wxr([base({ id: 1, content: '<!-- wp:paragraph --><p>x</p><!-- /wp:paragraph --><!-- wp:latest-posts {"postsToShow":3} /--><!-- wp:acf/hero {"id":"b1"} /--><!-- wp:more --><!--more--><!-- /wp:more -->' }), base({ id: 2, content: '<p>クラシック</p>' }), base({ id: 3, content: '<!-- wp:query --><!-- wp:post-template --><!-- /wp:post-template --><!-- /wp:query -->' })]));
    expect(a.blocks.dynamic).toEqual(expect.arrayContaining([{ name: 'core/latest-posts', count: 1 }, { name: 'core/query', count: 1 }, { name: 'core/post-template', count: 1 }]));
    expect(a.blocks.dynamic.map((b) => b.name)).not.toContain('core/paragraph'); expect(a.blocks.dynamic.map((b) => b.name)).not.toContain('core/more');
    expect(a.blocks.plugin).toEqual([{ name: 'acf/hero', count: 1 }]);
    expect(a.builders).toMatchObject({ gutenberg: 2, classic: 1 });
    expect(risk(a, 'dynamic_blocks')!.level).toBe('high');
  });
  it('ページビルダー(Elementor・Divi・WPBakery)を検出', () => {
    const a = auditWxr(wxr([base({ id: 1, meta: { _elementor_data: '[]' } }), base({ id: 2, content: '[et_pb_section][et_pb_row][/et_pb_row][/et_pb_section]' }), base({ id: 3, content: '[vc_row][vc_column][/vc_column][/vc_row]' })]));
    expect(a.builders).toMatchObject({ elementor: 1, divi: 1, wpbakery: 1 });
    expect(risk(a, 'page_builder')!.count).toBe(3);
  });
  it('カスタムフィールド: ACF(名前と _名前=field_xxx の対)・SEO・アイキャッチ・その他に分類し、WordPress の内部キーは除く', () => {
    const a = auditWxr(wxr([base({ id: 1, meta: { price: '1200', _price: 'field_abc123', _yoast_wpseo_title: 'T', _thumbnail_id: '9', _edit_last: '1', _wp_page_template: 'x', cta_label: '申し込み' } }), base({ id: 2, meta: { price: '800', _price: 'field_abc123' } })]));
    expect(a.meta.map((m) => [m.key, m.count, m.kind])).toEqual([['price', 2, 'acf'], ['_thumbnail_id', 1, 'thumbnail'], ['_yoast_wpseo_title', 1, 'seo'], ['cta_label', 1, 'custom']]);
    expect(risk(a, 'custom_meta')!.message).toContain('公式ドキュメントでは'); expect(risk(a, 'acf')!.count).toBe(1);
  });
  it('スラッグ: %エンコード・重複(同じ投稿タイプ)・空。独自タクソノミー。日付: 0000-00-00 と予約の取りこぼし', () => {
    const a = auditWxr(wxr([base({ id: 1, slug: '%e6%97%a5%e8%a8%98' }), base({ id: 2, slug: 'dup' }), base({ id: 3, slug: 'DUP' }), base({ id: 4, type: 'page', slug: 'dup' }), base({ id: 5, slug: '' }), base({ id: 6, dateGmt: null }), base({ id: 7, status: 'future', dateGmt: '2026-01-01T00:00:00Z' })], [{ taxonomy: 'category', slug: 'a' }, { taxonomy: 'genre', slug: 'jazz' }]), { now: new Date('2026-11-09T00:00:00Z') });
    expect(a.slugs).toMatchObject({ encoded: 1, empty: 1, duplicates: [{ type: 'post', slug: 'dup', ids: [2, 3] }] });
    expect(a.dates).toEqual({ zeroGmt: 1, missedSchedule: 1 });
    expect(a.taxonomies).toEqual([{ taxonomy: 'category', terms: 1, custom: false }, { taxonomy: 'genre', terms: 1, custom: true }]);
    expect(risk(a, 'slug_encoded')!.message).toContain('可能性'); expect(risk(a, 'custom_taxonomy')!.message).toContain('genre');
    expect(risk(a, 'status_downgrade')).toBeUndefined();
  });
  it('メディア: ホスト別の件数・公開されていないホスト(.local・localhost・私的 IP)・URL なし。private / pending は下書きになる注意', () => {
    const att = (id: number, url: string | null) => base({ id, type: 'attachment', status: 'inherit', attachmentUrl: url });
    const a = auditWxr(wxr([att(1, 'https://mysite.local/wp-content/uploads/a.jpg'), att(2, 'http://192.168.1.5:8080/a.jpg'), att(3, 'https://cdn.example.com/a.jpg'), att(4, null), base({ id: 5, status: 'private' }), base({ id: 6, status: 'pending' })]));
    expect(a.media).toMatchObject({ attachments: 4, withoutUrl: 1, hosts: { 'mysite.local': 1, '192.168.1.5:8080': 1, 'cdn.example.com': 1 }, privateHosts: ['mysite.local', '192.168.1.5:8080'] });
    expect(risk(a, 'media_private_host')!.level).toBe('high'); expect(risk(a, 'status_downgrade')!.count).toBe(2);
  });
  it('本文内の旧サイトへのリンク(?p= 形式・アップロードは別)を数える', () => {
    const a = auditWxr(wxr([base({ id: 1, content: '<a href="https://blog.example.com/p2/">a</a> <a href="https://blog.example.com/?p=3">b</a> <a href="/wp-content/uploads/x.pdf">c</a> <a href="https://other.com/">d</a>' })]));
    expect(a.internalLinks).toEqual({ total: 3, shortForm: 1, media: 1 });
    expect(risk(a, 'internal_links')!.count).toBe(2);
  });
  it('注意点は重大度(high → medium → low)、件数の多い順。何もなければ空。Markdown に出力できる', () => {
    const a = auditWxr(wxr([base({ id: 1, meta: { price: '1' }, content: '[caption]<img src="x">c[/caption] [x]' })]));
    const levels = a.risks.map((r) => r.level);
    expect(levels).toEqual([...levels].sort((x, y) => ['high', 'medium', 'low'].indexOf(x) - ['high', 'medium', 'low'].indexOf(y)));
    expect(auditWxr(wxr([base({ id: 1, content: '<p>普通の記事</p>' })])).risks).toEqual([]);
    const md = auditToMarkdown(a);
    expect(md).toContain('# 移行前の監査: ブログ'); expect(md).toContain('| post | publish 1 |'); expect(md).toContain('custom_meta');
  });
  it('parseWxr の結果をそのまま渡せる(最小の WXR)', () => {
    const x = parseWxr('<rss><channel><title>T</title><link>https://a.example</link><wp:wxr_version>1.2</wp:wxr_version><item><title>x</title><link>https://a.example/x/</link><wp:post_id>1</wp:post_id><wp:post_type>post</wp:post_type><wp:status>publish</wp:status><wp:post_name>x</wp:post_name><content:encoded><![CDATA[<p>a</p>]]></content:encoded></item></channel></rss>');
    expect(auditWxr(x).counts).toEqual({ post: { publish: 1 } });
  });
});
