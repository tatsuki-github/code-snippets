import { describe, expect, it } from 'vitest';
import { buildSite, checkHref, checkSrc, markdownToHtml, SiteBuildError, type SiteConfig } from './siteBuilder';

const desc = 'これは検索結果に表示される説明文です。七十文字前後の長さにしておくと、切れずに表示されます。サイトの内容を簡潔に説明します。';
const base: SiteConfig = {
  name: 'サンプル商店',
  baseUrl: 'https://shop.example.com/',
  description: desc,
  ogImage: 'https://shop.example.com/og.png',
  nav: [{ label: '会社概要', href: '/about/' }],
  pages: [
    { path: '/', title: 'サンプル商店', description: desc, sections: [{ type: 'hero', heading: 'こんにちは', cta: { label: '見る', href: '/about/' } }] },
    { path: '/about/', title: '会社概要', description: desc, sections: [{ type: 'table', heading: '概要', rows: [['社名', '株式会社サンプル'], ['所在地', '熊本県']] }] },
  ],
};
const throwsSite = (c: SiteConfig, m?: RegExp) => {
  expect(() => buildSite(c)).toThrow(SiteBuildError);
  if (m) expect(() => buildSite(c)).toThrow(m);
};
const withSections = (sections: SiteConfig['pages'][number]['sections']): SiteConfig => ({ ...base, pages: [base.pages[0]!, { ...base.pages[1]!, sections }] });
const about = (c: SiteConfig) => buildSite(c).files['about/index.html']!;

describe('siteBuilder: 出力一式', () => {
  const r = buildSite({ ...base, posts: [{ slug: 'hello', title: '開店しました', date: '2026-01-05', description: '開店のお知らせ', body: '# 見出し\n\n本文' }] });
  it('ページ・CSS・sitemap・robots・feed・404・_headers を返す', () => {
    expect(Object.keys(r.files).sort()).toEqual(['404.html', '_headers', 'about/index.html', 'assets/site.css', 'blog/hello/index.html', 'blog/index.html', 'feed.xml', 'index.html', 'robots.txt', 'sitemap.xml']);
    expect(r.urls).toEqual(['/', '/about/', '/blog/', '/blog/hello/']);
  });
  it('同じ入力なら同じ出力（日時に依存しない）', () => {
    expect(buildSite({ ...base })).toEqual(buildSite({ ...base }));
  });
  it('ページの基本: doctype・lang・viewport・canonical・OGP・スキップリンク・main', () => {
    const html = r.files['index.html']!;
    expect(html.startsWith('<!doctype html>\n<html lang="ja">')).toBe(true);
    expect(html).toContain('<meta name="viewport" content="width=device-width,initial-scale=1">');
    expect(html).toContain('<link rel="canonical" href="https://shop.example.com/">');
    expect(html).toContain('<meta property="og:image" content="https://shop.example.com/og.png">');
    expect(html).toContain('<a class="skip" href="#main">');
    expect(html).toContain('<main id="main">');
    expect(html).not.toMatch(/<script(?![^>]*ld\+json)/);
  });
  it('下層ページの title は「ページ名 | サイト名」、パンくずとアクティブなメニュー', () => {
    const html = r.files['about/index.html']!;
    expect(html).toContain('<title>会社概要 | サンプル商店</title>');
    expect(html).toContain('<a href="/about/" aria-current="page">会社概要</a>');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(r.files['index.html']).not.toContain('aria-current');
  });
  it('どのページも h1 は 1 つ', () => {
    for (const [path, html] of Object.entries(r.files)) if (path.endsWith('.html')) expect(html.match(/<h1[ >]/g)?.length, path).toBe(1);
  });
  it('sitemap は https の絶対 URL（記事は日付つき）、robots は sitemap を指す', () => {
    expect(r.files['sitemap.xml']).toContain('<loc>https://shop.example.com/about/</loc>');
    expect(r.files['sitemap.xml']).toContain('<loc>https://shop.example.com/blog/hello/</loc><lastmod>2026-01-05</lastmod>');
    expect(r.files['sitemap.xml']).not.toContain('404');
    expect(r.files['robots.txt']).toContain('Sitemap: https://shop.example.com/sitemap.xml');
  });
  it('記事: BlogPosting・# は h2・フィード', () => {
    const post = r.files['blog/hello/index.html']!;
    expect(post).toContain('"@type":"BlogPosting"');
    expect(post).toContain('<h2>見出し</h2>');
    expect(post).toContain('<meta property="og:type" content="article">');
    expect(r.files['feed.xml']).toContain('<title>開店しました</title>');
    expect(r.files['feed.xml']).toContain('Mon, 05 Jan 2026');
    expect(r.files['blog/index.html']).toContain('href="/blog/hello/"');
  });
  it('_headers: スクリプトを許可せず、404 は noindex', () => {
    expect(r.files._headers).toContain("default-src 'none'");
    expect(r.files._headers).not.toContain('script-src');
    expect(r.files['404.html']).toContain('<meta name="robots" content="noindex,follow">');
  });
  it('CSS はファイル名にハッシュが付く（内容が変われば URL が変わる）', () => {
    const a = buildSite(base).files['index.html']!.match(/site\.css\?v=(\w+)/)![1];
    const b = buildSite({ ...base, theme: { accent: '#7c2d12' } }).files['index.html']!.match(/site\.css\?v=(\w+)/)![1];
    expect(a).not.toBe(b);
  });
});

describe('siteBuilder: 区画', () => {
  it('全種類の区画を並べても 1 ページとして成立し、h2 が見出しに使われる', () => {
    const html = about(
      withSections([
        { type: 'features', heading: '特長', items: [{ title: 'A', body: 'a', icon: '⚡', href: '/' }] },
        { type: 'steps', heading: '流れ', items: [{ title: '1', body: 'x' }] },
        { type: 'pricing', heading: '料金', note: '税込', plans: [{ name: 'P', price: '¥1,000', period: '/月', features: ['f'], cta: { label: '申込', href: '/' }, highlighted: true }] },
        { type: 'testimonials', heading: '声', items: [{ quote: '良い', name: '山田', role: '店長' }] },
        { type: 'faq', heading: '質問', items: [{ question: 'Q?', answer: 'A' }] },
        { type: 'stats', items: [{ value: '10', label: '件' }] },
        { type: 'gallery', heading: '写真', items: [{ src: '/img/a.jpg', alt: '外観', caption: '外観', width: 400, height: 300 }] },
        { type: 'team', heading: '人', items: [{ name: '田中', role: '代表', bio: '略歴', image: { src: '/img/t.jpg', alt: '田中' } }] },
        { type: 'timeline', heading: '沿革', items: [{ label: '2020', body: '設立' }] },
        { type: 'table', heading: '表', columns: ['a', 'b'], rows: [['1', '2']] },
        { type: 'text', heading: '本文', body: '段落' },
        { type: 'cta', heading: '連絡を', cta: { label: '問い合わせ', href: '#contact' } },
        { type: 'access', heading: '場所', address: '熊本', hours: [{ label: '平日', value: '9-18' }], tel: '096-000-0000', email: 'a@example.com', mapUrl: 'https://maps.example.com/x' },
        { type: 'contact', heading: '問い合わせ', action: '/api/contact', privacyHref: '/' },
      ]),
    );
    for (const h of ['特長', '流れ', '料金', '声', '質問', '写真', '人', '沿革', '表', '本文', '連絡を', '場所', '問い合わせ']) expect(html).toContain(`>${h}</h2>`);
    expect(html).toContain('<script type="application/ld+json">');
    expect(html).toContain('"@type":"FAQPage"');
    expect(html).toContain('<a href="tel:096-000-0000">');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('width="400" height="300"');
  });
  it('table: columns なしは左の列が行見出し、列数が合わなければ例外', () => {
    expect(about(base)).toContain('<th scope="row">社名</th><td>株式会社サンプル</td>');
    throwsSite(withSections([{ type: 'table', heading: 't', columns: ['a', 'b'], rows: [['1']] }]), /列数/);
  });
  it('contact: 自動投稿よけの項目・必須・autocomplete・送信先 origin を CSP に追加', () => {
    const r = buildSite(withSections([{ type: 'contact', heading: 'c', action: 'https://forms.example.com/s/1', fields: [{ name: 'name', label: '名前', required: true }, { name: 'email', label: 'メール', type: 'email' }] }]));
    const html = r.files['about/index.html']!;
    expect(html).toContain('name="website" tabindex="-1" autocomplete="off"');
    expect(html).toContain('autocomplete="email"');
    expect(html).toContain('<form method="post" action="https://forms.example.com/s/1">');
    expect(r.files._headers).toContain("form-action 'self' https://forms.example.com;");
  });
  it('posts 区画: 新しい順・limit・「すべて」リンク', () => {
    const posts = [1, 2, 3].map((n) => ({ slug: `p${n}`, title: `記事${n}`, date: `2026-01-0${n}`, description: 'd', body: 'b' }));
    const html = buildSite({ ...base, posts, pages: [{ ...base.pages[0]!, sections: [{ type: 'hero', heading: 'h' }, { type: 'posts', heading: '新着', limit: 2 }] }, base.pages[1]!] }).files['index.html']!;
    expect(html.indexOf('記事3')).toBeLessThan(html.indexOf('記事2'));
    expect(html).not.toContain('記事1</a>');
    expect(html).toContain('すべての記事');
  });
  it('先頭が hero でないページは page-head の h1（heading があればそれ）', () => {
    expect(about(base)).toContain('<h1>会社概要</h1>');
    expect(about({ ...base, pages: [base.pages[0]!, { ...base.pages[1]!, heading: '私たちについて' }] })).toContain('<h1>私たちについて</h1>');
  });
  it('noindex のページは sitemap から外れ、robots で除外される', () => {
    const r = buildSite({ ...base, pages: [...base.pages, { path: '/thanks/', title: 'ありがとう', description: desc, noindex: true, sections: [{ type: 'text', body: '送信しました' }] }] });
    expect(r.files['sitemap.xml']).not.toContain('/thanks/');
    expect(r.files['robots.txt']).toContain('Disallow: /thanks/');
    expect(r.files['thanks/index.html']).toContain('noindex');
  });
});

describe('siteBuilder: エスケープと入力検査', () => {
  const evil = '<script>alert(1)</script>"\'&';
  it('文章はすべてエスケープされ、タグとして出ない', () => {
    const r = buildSite({
      ...base,
      name: evil,
      pages: [{ ...base.pages[0]!, title: evil, sections: [{ type: 'hero', heading: evil, lead: evil, cta: { label: evil, href: '/about/' } }, { type: 'faq', heading: evil, items: [{ question: evil, answer: '</script><script>alert(2)</script>' }] }] }, { ...base.pages[1]!, sections: [{ type: 'text', body: `${evil}\n\n- ${evil}\n\n\`${evil}\`` }] }],
    });
    for (const html of Object.values(r.files)) {
      expect(html).not.toContain('<script>alert');
      expect(html).not.toContain('</script><script>');
    }
    expect(r.files['index.html']).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    // JSON-LD の中の < もエスケープされる
    expect(r.files['index.html']).toContain('\\u003c/script\\u003e');
  });
  it('危険なリンク先・画像は例外（javascript: / data: / プロトコル相対 / 空白）', () => {
    for (const href of ['javascript:alert(1)', 'data:text/html,x', '//evil.example.com', ' java\nscript:x', '', 'http://', 'a b']) {
      expect(() => checkHref(href), href).toThrow(SiteBuildError);
    }
    for (const src of ['javascript:x', 'data:image/png;base64,AAAA', '//evil.example.com/a.png', 'http://example.com/a.png', 'a"b.png']) expect(() => checkSrc(src), src).toThrow(SiteBuildError);
    expect(checkHref('mailto:a@example.com')).toBe('mailto:a@example.com');
    expect(checkSrc('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    throwsSite(withSections([{ type: 'cta', heading: 'h', cta: { label: 'x', href: 'javascript:alert(1)' } }]), /URL が不正/);
    throwsSite(withSections([{ type: 'gallery', heading: 'g', items: [{ src: 'javascript:1', alt: 'x' }] }]), /画像の場所/);
    throwsSite(withSections([{ type: 'text', body: '[x](javascript:alert(1))' }]), /URL が不正/);
    throwsSite({ ...base, nav: [{ label: 'x', href: 'javascript:1' }] });
  });
  it('baseUrl・ogImage・mapUrl は https のみ', () => {
    throwsSite({ ...base, baseUrl: 'http://shop.example.com' }, /https/);
    throwsSite({ ...base, baseUrl: 'https://shop.example.com"><script>' });
    throwsSite({ ...base, ogImage: 'http://x.example.com/a.png' }, /https/);
    throwsSite(withSections([{ type: 'access', heading: 'a', address: 'x', mapUrl: 'javascript:1' }]));
  });
  it('accent: 形式とコントラスト（白い文字で 4.5 以上）を検査', () => {
    throwsSite({ ...base, theme: { accent: 'red' } }, /#rrggbb/);
    throwsSite({ ...base, theme: { accent: '#ffff00' } }, /コントラスト/);
    throwsSite({ ...base, theme: { accent: '#0b5cad;}body{display:none' } });
    expect(buildSite({ ...base, theme: { preset: 'warm', accent: '#7c2d12' } }).files['assets/site.css']).toContain('--accent:#7c2d12');
    throwsSite({ ...base, theme: { preset: 'nope' as never } });
  });
  it('path・slug・id・日付・項目名が不正なら例外', () => {
    throwsSite({ ...base, pages: [...base.pages, { ...base.pages[1]! }] }, /重複/);
    throwsSite({ ...base, pages: [...base.pages, { ...base.pages[1]!, path: '/../etc/' }] }, /path が不正/);
    throwsSite({ ...base, pages: [...base.pages, { ...base.pages[1]!, path: '/About/' }] }, /path が不正/);
    throwsSite({ ...base, pages: [...base.pages, { ...base.pages[1]!, path: '/a' }] }, /path が不正/);
    throwsSite({ ...base, pages: [base.pages[1]!] }, /トップページ/);
    throwsSite({ ...base, posts: [{ slug: '../x', title: 't', date: '2026-01-01', description: 'd', body: 'b' }] }, /slug/);
    throwsSite({ ...base, posts: [{ slug: 'x', title: 't', date: '2026-02-30', description: 'd', body: 'b' }] }, /日付/);
    throwsSite({ ...base, pages: [{ ...base.pages[0]!, updated: '2026/01/01' }, base.pages[1]!] }, /日付/);
    throwsSite({ ...base, posts: [{ slug: 'a', title: 't', date: '2026-01-01', description: 'd', body: 'b' }], pages: [...base.pages, { path: '/blog/a/', title: 't', description: desc, sections: [{ type: 'text', body: 'x' }] }] }, /重複/);
    throwsSite(withSections([{ type: 'text', id: 'Bad Id', body: 'x' }]), /id が不正/);
    throwsSite(withSections([{ type: 'text', id: 'a', body: 'x' }, { type: 'text', id: 'a', body: 'y' }]), /重複/);
    throwsSite(withSections([{ type: 'contact', heading: 'c', action: '/x', fields: [{ name: 'a"b', label: 'x' }] }]), /項目名/);
    throwsSite(withSections([{ type: 'contact', heading: 'c', action: '/x', fields: [{ name: 'website', label: 'x' }] }]), /項目名/);
    throwsSite({ ...base, lang: 'ja"><x' }, /lang/);
    throwsSite({ ...base, organization: { type: 'Org"x' } }, /organization/);
  });
  it('空の一覧・hero の位置・posts なしの posts 区画・必須の文字が空なら例外', () => {
    throwsSite(withSections([{ type: 'features', heading: 'f', items: [] }]), /空/);
    throwsSite(withSections([{ type: 'text', body: 'x' }, { type: 'hero', heading: 'h' }]), /先頭/);
    throwsSite(withSections([{ type: 'posts', heading: 'p' }]), /posts/);
    throwsSite(withSections([{ type: 'text', heading: 'x', body: '  ' }]), /body/);
    throwsSite(withSections([]), /sections/);
    throwsSite({ ...base, name: ' ' }, /name/);
    throwsSite(withSections([{ type: 'gallery', heading: 'g', items: [{ src: '/a.jpg' } as never] }]), /alt/);
    throwsSite(withSections([{ type: 'access', heading: 'a' }]), /access/);
    throwsSite(withSections([{ type: 'access', heading: 'a', tel: '<b>' }]), /電話/);
    throwsSite(withSections([{ type: 'unknown' } as never]));
  });
});

describe('siteBuilder: warnings（公開前に直すべき点）', () => {
  it('存在しない内部リンクと、ページ内にないアンカー', () => {
    const r = buildSite({ ...base, nav: [{ label: 'x', href: '/missing/' }, { label: 'y', href: '/about/#nope' }, { label: 'ok', href: '/about/#table-1' }, { label: 'f', href: '/files/menu.pdf' }, { label: 'e', href: 'https://example.org/x' }] });
    expect(r.warnings.some((w) => w.includes('/missing/'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('#nope'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('#table-1'))).toBe(false);
    expect(r.warnings.some((w) => w.includes('menu.pdf'))).toBe(false);
    expect(r.warnings.filter((w) => w.includes('/missing/')).length).toBe(1); // 共通メニューは 1 回だけ
  });
  it('問題がなければ warnings は空', () => {
    expect(buildSite(base).warnings).toEqual([]);
  });
  it('description の長さ・長い title・ogImage なし', () => {
    const r = buildSite({ ...base, ogImage: undefined, pages: [{ ...base.pages[0]!, description: '短い' }, { ...base.pages[1]!, title: 'あ'.repeat(70) }] });
    expect(r.warnings.some((w) => w.includes('description'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('title が長め'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('ogImage'))).toBe(true);
  });
});

describe('markdownToHtml', () => {
  it('見出し・段落・箇条書き・番号・引用・コード・強調・リンク・画像・罫線', () => {
    const html = markdownToHtml('# 大\n## 中\n\n本文 **太字** と *斜体* と `code<b>` と [リンク](/a/?x=1&y=2)\n\n- a\n- b\n\n1. c\n2. d\n\n> 引用\n\n```\n<div>\n```\n\n![図](/i.png)\n\n---', 2);
    expect(html).toContain('<h2>大</h2>');
    expect(html).toContain('<h3>中</h3>');
    expect(html).toContain('<strong>太字</strong>');
    expect(html).toContain('<em>斜体</em>');
    expect(html).toContain('<code>code&lt;b&gt;</code>');
    expect(html).toContain('<a href="/a/?x=1&amp;y=2">リンク</a>');
    expect(html).toContain('<ul><li>a</li><li>b</li></ul>');
    expect(html).toContain('<ol><li>c</li><li>d</li></ol>');
    expect(html).toContain('<blockquote><p>引用</p></blockquote>');
    expect(html).toContain('<pre><code>&lt;div&gt;</code></pre>');
    expect(html).toContain('<img src="/i.png" alt="図" loading="lazy">');
    expect(html).toContain('<hr>');
  });
  it('生の HTML は書けない・閉じていないコードや改行コードの違いも安全', () => {
    expect(markdownToHtml('<img src=x onerror=alert(1)>')).toBe('<p>&lt;img src=x onerror=alert(1)&gt;</p>');
    expect(markdownToHtml('```\n<script>x</script>')).toBe('<pre><code>&lt;script&gt;x&lt;/script&gt;</code></pre>');
    expect(markdownToHtml('a\r\nb\r\n\r\nc')).toBe('<p>a\nb</p>\n<p>c</p>');
    expect(markdownToHtml('')).toBe('');
    expect(markdownToHtml('### x', 5)).toContain('<h6>');
  });
});
