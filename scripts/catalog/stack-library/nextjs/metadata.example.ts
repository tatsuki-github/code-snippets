/**
 * 使用例。実際は次のファイルに分ける:
 *   lib/site.ts           … site = createSiteMetadata({...})
 *   app/layout.tsx        … export const metadata = site.rootMetadata;
 *   app/blog/[slug]/page.tsx … export async function generateMetadata(...)
 *   app/sitemap.ts        … export default async function sitemap()
 *   app/robots.ts         … export default function robots()
 */
import type { Metadata, MetadataRoute } from 'next';
import { cache } from 'react';
import { createRobots, createSiteMetadata, createSitemap } from './metadata';

const isProduction = process.env.VERCEL_ENV ? process.env.VERCEL_ENV === 'production' : process.env.NODE_ENV === 'production';

// lib/site.ts
export const site = createSiteMetadata({
  name: 'サンプル商店',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  description: '手作りの道具を扱うお店です。',
  ogImage: '/og.png',
  locale: 'ja_JP',
  noindex: !isProduction, // プレビュー環境を検索結果に出さない
});

// app/layout.tsx
export const metadata: Metadata = site.rootMetadata;

// app/blog/[slug]/page.tsx — 本体と generateMetadata で同じ取得を cache() で共有する
type Post = { slug: string; title: string; excerpt: string; publishedAt: string; updatedAt: string; draft: boolean; cover?: string };
const getPost = cache(async (slug: string): Promise<Post | null> => {
  // return db.query.posts.findFirst({ where: eq(posts.slug, slug) });
  return { slug, title: 'はじめての投稿', excerpt: '概要', publishedAt: '2026-11-01', updatedAt: '2026-11-20', draft: false };
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; // Next.js 16 では params は Promise
  const post = await getPost(slug);
  if (!post) return { title: '見つかりません', robots: { index: false } };
  return site.pageMetadata({
    title: post.title,
    description: post.excerpt,
    path: `/blog/${post.slug}`,
    type: 'article',
    publishedTime: post.publishedAt,
    modifiedTime: post.updatedAt,
    image: post.cover,
    noindex: post.draft,
  });
}

// app/sitemap.ts
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts: Post[] = []; // await db.select().from(posts).where(eq(posts.draft, false))
  return createSitemap(site.url, [
    { path: '/', changeFrequency: 'weekly', priority: 1 },
    { path: '/about', priority: 0.5 },
    ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastModified: p.updatedAt })),
  ]);
}

// app/robots.ts（default export が 2 つになるので、この例では名前付きにしている）
export function robots(): MetadataRoute.Robots {
  return createRobots(site.url, { allowIndexing: isProduction, disallow: ['/api/', '/admin/', '/search'] });
}
