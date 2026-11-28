import { TaggedCache } from './taggedCache';

const cache = new TaggedCache<{ id: string; name: string }>({ maxEntries: 5000 });
let dbCalls = 0;
const loadProduct = (id: string) => cache.get(`product:${id}`, async () => { dbCalls++; return { id, name: `商品 ${id}` }; }, { ttlMs: 60_000, staleMs: 30_000, tags: ['products', `product:${id}`] });

// 100 人が同時に同じ商品を開いても、DB への問い合わせは 1 回
await Promise.all(Array.from({ length: 100 }, () => loadProduct('42')));
console.log(dbCalls); // 1

// 商品を更新したら、その商品のキャッシュだけ消す（一覧など「products」タグ全体も消せる）
await cache.invalidateTag('product:42');
