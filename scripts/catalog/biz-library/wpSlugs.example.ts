import { cleanSlug, planSlugs } from './wpSlugs';

console.log(cleanSlug('%e6%97%a5%e8%a8%98')); // { slug: '日記', changes: ['decoded'] }
const col = (t: string) => (t === 'post' ? 'posts' : t === 'page' ? 'pages' : null);
console.log(planSlugs([{ id: 1, type: 'post', slug: '%e6%97%a5%e8%a8%98', parentId: 0 }, { id: 2, type: 'post', slug: '日記', parentId: 0 }, { id: 3, type: 'post', slug: '', parentId: 0 }], col).map((p) => `${p.id}:${p.slug}`)); // 1:日記 2:日記-2 3:post-3
