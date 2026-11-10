import { tag } from './xmlLite';

export type SitemapPage = { url: string; lastModified?: string };
const HEADER = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
const FOOTER = '</urlset>\n';

function siteUrl(raw: string): URL {
  if (typeof raw !== 'string' || /[\s\u0000-\u001f\u007f#\\]|%(?![a-f\d]{2})/i.test(raw) || !/^https?:\/\//i.test(raw)) {
    throw new TypeError('フラグメントなしの HTTP(S) URL が必要です');
  }
  const url = new URL(raw);
  if (url.username || url.password) throw new TypeError('認証情報を含む URL は使用できません');
  return url;
}

/** 公開 URL の一覧から、サイトルートに置く UTF-8 サイトマップを作る。lastModified は YYYY-MM-DD。 */
export function writeSitemapXml(origin: string, pages: readonly SitemapPage[]): string {
  const site = siteUrl(origin);
  if (site.href !== `${site.origin}/`) throw new TypeError('origin はサイトのルート URL にしてください');
  if (!Array.isArray(pages) || pages.length === 0 || pages.length > 50_000) {
    throw new RangeError('1 ファイルにつき 1〜50,000 URL が必要です');
  }
  const seen = new Set<string>();
  const lines = [HEADER];
  let bytes = HEADER.length + FOOTER.length;
  for (const page of pages) {
    const url = siteUrl(page?.url);
    if (url.origin !== site.origin || url.href.length >= 2048) throw new RangeError('別オリジンまたは長すぎる URL です');
    if (seen.has(url.href)) throw new RangeError(`URL が重複しています: ${url.href}`);
    seen.add(url.href);
    const lastModified = page.lastModified;
    if (lastModified !== undefined) {
      const date = new Date(`${lastModified}T00:00:00Z`);
      if (typeof lastModified !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(lastModified)
        || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== lastModified) {
        throw new RangeError('lastModified は実在する YYYY-MM-DD にしてください');
      }
    }
    const line = tag('url', {}, [tag('loc', {}, url.href), lastModified && tag('lastmod', {}, lastModified)]) + '\n';
    bytes += line.length; // URL シリアライズ後の URL・日付・タグは ASCII
    if (bytes > 52_428_800) throw new RangeError('サイトマップが 50 MiB を超えています');
    lines.push(line);
  }
  lines.push(FOOTER);
  return lines.join('');
}
