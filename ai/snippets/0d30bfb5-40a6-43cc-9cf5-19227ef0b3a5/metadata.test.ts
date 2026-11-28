import { describe, expect, it } from 'vitest';
import { SITEMAP_MAX_URLS, createRobots, createSiteMetadata, createSitemap, normalizePath, normalizeSiteUrl } from './metadata';

const site = createSiteMetadata({ name: 'Shop', url: 'https://shop.example.com/', description: '既定の説明', ogImage: '/og.png', locale: 'ja_JP', twitterSite: '@shop' });

describe('normalize', () => {
  it('パスのクエリ・ハッシュ・末尾の / を外す', () => {
    expect(normalizePath('/blog/a/?utm_source=x#top')).toBe('/blog/a');
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/a//b')).toBe('/a/b');
    expect(() => normalizePath('blog')).toThrow();
    expect(() => normalizePath('//evil.example')).toThrow();
  });
  it('サイトの URL は origin + basePath', () => {
    expect(normalizeSiteUrl('https://a.example.com/docs/')).toBe('https://a.example.com/docs');
    expect(() => normalizeSiteUrl('ftp://a.example.com')).toThrow();
  });
});

describe('createSiteMetadata', () => {
  it('root layout の既定にテンプレート・metadataBase・OG を入れる', () => {
    const m = site.rootMetadata;
    expect(m.metadataBase).toBe('https://shop.example.com');
    expect(m.title).toEqual({ default: 'Shop', template: '%s | Shop' });
    expect(m.openGraph).toMatchObject({ siteName: 'Shop', locale: 'ja_JP', images: [{ url: '/og.png' }] });
    expect(m.robots).toEqual({ index: true, follow: true });
  });

  it('ページは canonical・OG・Twitter を毎回作り直す（浅いマージで siteName が消えない）', () => {
    const m = site.pageMetadata({ title: '商品 A', path: '/items/a?ref=top', description: '説明 A' });
    expect(m.title).toBe('商品 A');
    expect(m.alternates).toEqual({ canonical: '/items/a' });
    expect(m.openGraph).toMatchObject({ type: 'website', siteName: 'Shop', url: '/items/a', title: '商品 A | Shop', description: '説明 A', images: [{ url: '/og.png' }] });
    expect(m.twitter).toMatchObject({ card: 'summary_large_image', site: '@shop', title: '商品 A | Shop', images: ['/og.png'] });
  });

  it('記事は article 型と日時（ISO 8601）、hreflang の languages を出す', () => {
    const m = site.pageMetadata({ title: '記事', path: '/blog/x', type: 'article', publishedTime: '2026-11-01', modifiedTime: new Date('2026-11-02T00:00:00Z'), languages: { ja: '/blog/x', en: '/en/blog/x/' } });
    expect(m.openGraph).toMatchObject({ type: 'article', publishedTime: '2026-11-01T00:00:00.000Z', modifiedTime: '2026-11-02T00:00:00.000Z' });
    expect(m.alternates).toEqual({ canonical: '/blog/x', languages: { ja: '/blog/x', en: '/en/blog/x' } });
  });

  it('noindex はページ単位とサイト全体の両方で効く', () => {
    expect(site.pageMetadata({ title: 't', path: '/search', noindex: true }).robots).toMatchObject({ index: false, follow: false });
    const preview = createSiteMetadata({ name: 'S', url: 'https://preview.example.com', description: 'd', noindex: true });
    expect(preview.rootMetadata.robots).toMatchObject({ index: false });
    expect(preview.pageMetadata({ title: 't', path: '/' }).robots).toMatchObject({ index: false });
  });

  it('absoluteTitle はテンプレートを使わない。画像がなければ summary カード', () => {
    const s = createSiteMetadata({ name: 'S', url: 'https://s.example.com', description: 'd' });
    const m = s.pageMetadata({ title: 'トップ', path: '/', absoluteTitle: true });
    expect(m.title).toEqual({ absolute: 'トップ' });
    expect(m.twitter).toMatchObject({ card: 'summary', title: 'トップ' });
  });

  it('%s のないテンプレートは拒む', () => {
    expect(() => createSiteMetadata({ name: 'S', url: 'https://s.example.com', description: 'd', titleTemplate: 'S' })).toThrow(/%s/);
  });
});

describe('createSitemap', () => {
  it('URL を絶対化し、重複を除き、日時を ISO にする', () => {
    const sm = createSitemap('https://shop.example.com/', [
      { path: '/', priority: 1 },
      { path: '/items/a/', lastModified: '2026-11-01', languages: { en: '/en/items/a' } },
      { path: '/items/a?x=1' },
    ]);
    expect(sm).toEqual([
      { url: 'https://shop.example.com/', priority: 1 },
      { url: 'https://shop.example.com/items/a', lastModified: '2026-11-01T00:00:00.000Z', alternates: { languages: { en: 'https://shop.example.com/en/items/a' } } },
    ]);
  });
  it('priority の範囲外と件数の上限超えは拒む', () => {
    expect(() => createSitemap('https://s.example.com', [{ path: '/', priority: 2 }])).toThrow(/priority/);
    const many = Array.from({ length: SITEMAP_MAX_URLS + 1 }, (_, i) => ({ path: `/p/${i}` }));
    expect(() => createSitemap('https://s.example.com', many)).toThrow(/generateSitemaps/);
    expect(createSitemap('https://s.example.com', many.slice(0, SITEMAP_MAX_URLS))).toHaveLength(SITEMAP_MAX_URLS);
  });
});

describe('createRobots', () => {
  it('本番は allow とサイトマップ、それ以外は全体 Disallow', () => {
    expect(createRobots('https://s.example.com', { allowIndexing: true, disallow: ['/api/'] })).toEqual({
      rules: { userAgent: '*', allow: '/', disallow: ['/api/'] },
      sitemap: ['https://s.example.com/sitemap.xml'],
      host: 'https://s.example.com',
    });
    expect(createRobots('https://s.example.com', { allowIndexing: false })).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });
});
