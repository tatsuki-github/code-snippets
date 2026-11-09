import { buildPatch } from './wpEmdashPatch';
import type { WxrItem } from './wxrParse';

const item = { id: 1, type: 'post', status: 'publish', title: '桜の季節', slug: 'sakura', dateGmt: '2026-04-01T03:00:00Z', author: 'admin',
  terms: [{ domain: 'category', slug: 'news', name: 'お知らせ' }, { domain: 'post_tag', slug: '%e6%a1%9c', name: '桜' }],
  meta: { price: '1,200', _yoast_wpseo_title: '%%title%% %%sep%% %%sitename%%', _yoast_wpseo_metadesc: '桜の便り' } } as unknown as WxrItem;
const patch = buildPatch(item, { slug: 'sakura', seo: true, siteName: '日記', fieldMap: { price: { field: 'price' } }, fieldTypes: { price: 'number' }, bylineOf: () => 'BYL1' });
console.log(JSON.stringify(patch));
// → content_update の本文: { slug, data: { price: 1200 }, publishedAt, seo: { title: '桜の季節 - 日記', description: '桜の便り' }, taxonomies: { category: ['news'], tag: ['桜'] }, bylines: [{ bylineId: 'BYL1' }] }
