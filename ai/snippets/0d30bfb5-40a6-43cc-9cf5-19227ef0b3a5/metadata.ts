/**
 * Metadata（generateMetadata）と sitemap.ts / robots.ts をサイト全体で揃える（Next.js 16 App Router）。
 * - createSiteMetadata(site) が root layout 用の既定（metadataBase・タイトルのテンプレート・OG/Twitter・robots）と、
 *   ページ用の pageMetadata({ title, description, path, … })（canonical・OG/Twitter・noindex）を返す。
 * - Next.js はセグメント間の metadata を「浅く」マージするので、ページで openGraph を書くと layout の openGraph（siteName・画像など）が丸ごと消える。
 *   pageMetadata は毎回 openGraph / twitter を全部作り直してこの落とし穴を避ける。
 * - noindex はサイト全体（プレビュー環境など）とページ単位の両方で切り替えられる。robots.ts も同じ判定で全体を Disallow にする。
 * - createSitemap は URL を絶対化・重複除去し、50,000 件の上限を超えたら例外にする（超えるなら generateSitemaps で分ける）。
 *
 * 置き場所: lib/metadata.ts。app/layout.tsx で `export const metadata = site.rootMetadata;`、
 *   各 page.tsx で `export async function generateMetadata({ params }) { const { slug } = await params; return site.pageMetadata({...}); }`、
 *   app/sitemap.ts で `export default function sitemap() { return createSitemap(site.url, entries); }`、app/robots.ts も同様。
 * 注意:
 * - generateMetadata の params は Next.js 16 では Promise。同じデータの取得はページ本体と React の cache() で共有する（2 回取得しない）。
 * - 'use cache' の generateMetadata では URL オブジェクトを返せないので、ここでは metadataBase を文字列で返す。
 * - canonical はクエリを含めない（並び替えや utm_ の付いた URL を正規 URL にしない）。
 */
import type { Metadata, MetadataRoute } from 'next';

export type SiteConfig = {
  /** サイト名（タイトルのテンプレートと og:site_name）。 */
  name: string;
  /** 本番の URL（https://example.com。末尾の / は付けても付けなくてもよい）。 */
  url: string;
  description: string;
  /** 既定の OG 画像（/og.png のような相対パスか絶対 URL、推奨 1200x630）。 */
  ogImage?: string;
  /** og:locale（例 'ja_JP'）。 */
  locale?: string;
  /** Twitter（X）のアカウント（@ 付き）。 */
  twitterSite?: string;
  /** タイトルのテンプレート（既定 '%s | <name>'）。 */
  titleTemplate?: string;
  /** サイト全体を検索エンジンに載せない（プレビュー・ステージング）。例: process.env.VERCEL_ENV !== 'production' */
  noindex?: boolean;
};

export type PageMetadataInput = {
  title: string;
  description?: string;
  /** サイト内のパス（/blog/hello）。canonical と og:url になる。クエリとハッシュは捨てる。 */
  path: string;
  /** ページの OG 画像（なければサイトの既定）。opengraph-image.tsx を置く場合は省略する。 */
  image?: string | { url: string; width?: number; height?: number; alt?: string };
  /** このページだけ検索エンジンに載せない（検索結果・下書き・会員ページなど）。 */
  noindex?: boolean;
  type?: 'website' | 'article';
  publishedTime?: string | Date;
  modifiedTime?: string | Date;
  /** 言語ごとの URL（hreflang）。{ ja: '/blog/hello', en: '/en/blog/hello', 'x-default': '/blog/hello' } */
  languages?: Record<string, string>;
  /** テンプレートを使わずにこのまま出す（トップページなど）。 */
  absoluteTitle?: boolean;
};

/** サイト内のパスを正規化する（/ で始め、クエリ・ハッシュを捨て、末尾の / をトップ以外で外す）。 */
export function normalizePath(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error(`path はサイト内のパス（/ で始まる）にしてください: ${path}`);
  const p = path.split(/[?#]/)[0]!.replace(/\/{2,}/g, '/');
  return p.length > 1 ? p.replace(/\/+$/, '') : '/';
}

/** サイトの URL を検証して origin（+ basePath）にする。 */
export function normalizeSiteUrl(url: string): string {
  const u = new URL(url);
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error(`サイトの URL は http(s) にしてください: ${url}`);
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
}

const iso = (d: string | Date | undefined) => (d === undefined ? undefined : new Date(d).toISOString());
const NOINDEX = { index: false, follow: false, googleBot: { index: false, follow: false } } as const;

export function createSiteMetadata(site: SiteConfig) {
  const base = normalizeSiteUrl(site.url);
  const template = site.titleTemplate ?? `%s | ${site.name}`;
  if (!template.includes('%s')) throw new Error('titleTemplate には %s を含めてください');
  const images = (img: PageMetadataInput['image']) => {
    const v = img ?? site.ogImage;
    return v === undefined ? undefined : [typeof v === 'string' ? { url: v } : v];
  };

  /** root layout（app/layout.tsx）の `export const metadata`。 */
  const rootMetadata: Metadata = {
    metadataBase: base,
    title: { default: site.name, template },
    description: site.description,
    applicationName: site.name,
    openGraph: { type: 'website', siteName: site.name, locale: site.locale, url: '/', title: site.name, description: site.description, images: images(undefined) },
    twitter: { card: 'summary_large_image', site: site.twitterSite, title: site.name, description: site.description, images: images(undefined)?.map((i) => i.url) },
    robots: site.noindex ? NOINDEX : { index: true, follow: true },
  };

  /** ページの generateMetadata が返す Metadata。 */
  function pageMetadata(p: PageMetadataInput): Metadata {
    const path = normalizePath(p.path);
    const description = p.description ?? site.description;
    const fullTitle = p.absoluteTitle ? p.title : template.replace('%s', p.title);
    const img = images(p.image);
    const languages = p.languages ? Object.fromEntries(Object.entries(p.languages).map(([k, v]) => [k, normalizePath(v)])) : undefined;
    const og: NonNullable<Metadata['openGraph']> =
      p.type === 'article'
        ? { type: 'article', publishedTime: iso(p.publishedTime), modifiedTime: iso(p.modifiedTime), siteName: site.name, locale: site.locale, url: path, title: fullTitle, description, images: img }
        : { type: 'website', siteName: site.name, locale: site.locale, url: path, title: fullTitle, description, images: img };
    return {
      title: p.absoluteTitle ? { absolute: p.title } : p.title,
      description,
      alternates: { canonical: path, ...(languages ? { languages } : {}) },
      openGraph: og,
      twitter: { card: img ? 'summary_large_image' : 'summary', site: site.twitterSite, title: fullTitle, description, images: img?.map((i) => i.url) },
      robots: site.noindex || p.noindex ? NOINDEX : { index: true, follow: true },
    };
  }

  return { url: base, rootMetadata, pageMetadata };
}

export type SitemapEntry = {
  path: string;
  lastModified?: string | Date;
  changeFrequency?: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority?: number;
  /** hreflang（言語 → パス）。 */
  languages?: Record<string, string>;
};

export const SITEMAP_MAX_URLS = 50_000;

/** app/sitemap.ts が返す配列を作る。URL を絶対化し、同じパスは後のものを捨てる。 */
export function createSitemap(siteUrl: string, entries: Iterable<SitemapEntry>): MetadataRoute.Sitemap {
  const base = normalizeSiteUrl(siteUrl);
  const seen = new Set<string>();
  const out: MetadataRoute.Sitemap = [];
  for (const e of entries) {
    const path = normalizePath(e.path);
    if (seen.has(path)) continue;
    seen.add(path);
    if (e.priority !== undefined && (e.priority < 0 || e.priority > 1)) throw new Error(`priority は 0〜1 にしてください: ${path}`);
    out.push({
      url: `${base}${path === '/' ? '/' : path}`,
      ...(e.lastModified !== undefined ? { lastModified: new Date(e.lastModified).toISOString() } : {}),
      ...(e.changeFrequency ? { changeFrequency: e.changeFrequency } : {}),
      ...(e.priority !== undefined ? { priority: e.priority } : {}),
      ...(e.languages ? { alternates: { languages: Object.fromEntries(Object.entries(e.languages).map(([k, v]) => [k, `${base}${normalizePath(v)}`])) } } : {}),
    });
  }
  if (out.length > SITEMAP_MAX_URLS) throw new Error(`サイトマップは 1 ファイル ${SITEMAP_MAX_URLS} 件までです（${out.length} 件）。generateSitemaps で分けてください`);
  return out;
}

export type RobotsOptions = {
  /** false なら全体を Disallow にする（プレビュー・ステージング）。 */
  allowIndexing: boolean;
  /** 検索エンジンに巡回させないパス（例: ['/api/', '/admin/', '/search']）。 */
  disallow?: string[];
  /** 追加のサイトマップ（既定は <siteUrl>/sitemap.xml だけ）。 */
  sitemaps?: string[];
};

/** app/robots.ts が返す値を作る。 */
export function createRobots(siteUrl: string, opts: RobotsOptions): MetadataRoute.Robots {
  const base = normalizeSiteUrl(siteUrl);
  if (!opts.allowIndexing) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', ...(opts.disallow?.length ? { disallow: opts.disallow } : {}) },
    sitemap: [`${base}/sitemap.xml`, ...(opts.sitemaps ?? [])],
    host: base,
  };
}
