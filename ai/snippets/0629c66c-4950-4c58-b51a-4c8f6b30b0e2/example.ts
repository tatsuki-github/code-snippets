import { createPoliteFetcher, extractLinks, htmlToText, isAllowedByRobots, parseRobots } from './scrape';

const ua = 'MyCrawler/1.0 (+https://example.com/bot; contact@example.com)'; // 連絡先つきの UA を名乗る
const fetcher = createPoliteFetcher({ userAgent: ua, minIntervalMs: 2000 });

const robots = parseRobots(await fetcher.get('https://example.com/robots.txt').catch(() => ''), ua);
if (isAllowedByRobots(robots, '/products')) {
  const html = await fetcher.get('https://example.com/products');
  console.log(htmlToText(html).slice(0, 200), extractLinks(html, 'https://example.com/products', { sameOrigin: true }));
}
// 利用規約・著作権・個人情報の扱いは別途確認すること
