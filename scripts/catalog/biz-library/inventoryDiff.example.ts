import { compareInventories, wpStatusToEmdash } from './inventoryDiff';

const source = [{ group: 'posts', slug: '%e6%97%a5%e8%a8%98', status: wpStatusToEmdash('publish', null), date: '2026-05-02T00:00:00Z' }, { group: 'posts', slug: 'lost', status: 'published' }];
const target = [{ group: 'posts', slug: '日記', status: 'published', date: '2026-05-02T09:00:00Z' }];
const d = compareInventories(source, target);
console.log(d.ok, d.missing.map((e) => e.slug), d.dateMismatch); // false [ 'lost' ] [ { key: 'posts/日記', ..., diffSec: 32400 } ]（9 時間のずれ = タイムゾーンの取り違え）
