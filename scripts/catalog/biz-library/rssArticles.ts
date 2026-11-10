import { parseXml, type XmlNode } from './xmlLite';

export type RssSource = { id: string; xml: string };
export type RssArticle = { sourceId: string; title: string | null; url: string | null; guid: string | null; publishedAt: string | null };
const elements = (node: XmlNode, name: string) => node.children.filter((child) => child.name === name && child.ns === '');

function httpUrl(text: string | undefined): string | null {
  if (!text || !/^https?:\/\//i.test(text)) return null;
  const url = URL.canParse(text) ? new URL(text) : null;
  return url && !url.username && !url.password ? url.href : null;
}

/** URL はフィード横断、URL がない項目の GUID はフィード内で重複排除する。入力順で先の項目を採用する。 */
export function collectRssArticles(sources: readonly RssSource[]): { articles: RssArticle[]; duplicate: number; skipped: number } {
  if (!Array.isArray(sources) || sources.length === 0) throw new TypeError('RSS ソースが 1 件以上必要です');
  const articles: RssArticle[] = [];
  const sourceIds = new Set<string>();
  const urls = new Set<string>();
  let duplicate = 0;
  let skipped = 0;
  for (const source of sources) {
    if (typeof source?.id !== 'string' || !source.id.trim() || sourceIds.has(source.id) || typeof source.xml !== 'string') {
      throw new TypeError('RSS ソースには一意の id と XML が必要です');
    }
    sourceIds.add(source.id);
    const root = parseXml(source.xml);
    const channels = elements(root, 'channel');
    if (root.name !== 'rss' || root.ns !== '' || root.attrs.version !== '2.0' || channels.length !== 1) {
      throw new SyntaxError(`RSS 2.0 の channel が必要です: ${source.id}`);
    }
    const guids = new Set<string>();
    for (const item of elements(channels[0], 'item')) {
      const guidNode = elements(item, 'guid')[0];
      const guid = guidNode?.text || null;
      const url = httpUrl(elements(item, 'link')[0]?.text)
        ?? (guidNode?.attrs.isPermaLink === 'false' ? null : httpUrl(guidNode?.text));
      if (!url && !guid) {
        skipped++;
        continue;
      }
      const seen = (url !== null && urls.has(url)) || (guid !== null && guids.has(guid));
      if (url) urls.add(url);
      if (guid) guids.add(guid);
      if (seen) {
        duplicate++;
        continue;
      }
      const published = elements(item, 'pubDate')[0]?.text ?? '';
      // タイムゾーンのない時刻を実行環境のローカル時刻で解釈しない。
      const time = /(?:Z|[+-]\d{2}:?\d{2}|\b(?:UT|UTC|GMT|[ECMP][SD]T))$/i.test(published) ? Date.parse(published) : NaN;
      articles.push({
        sourceId: source.id, title: elements(item, 'title')[0]?.text || null, url, guid,
        publishedAt: Number.isFinite(time) ? new Date(time).toISOString() : null,
      });
    }
  }
  return { articles, duplicate, skipped };
}
