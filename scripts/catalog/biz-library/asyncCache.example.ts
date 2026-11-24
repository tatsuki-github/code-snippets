import { createAsyncCache } from './asyncCache';

type Product = { id: string; name: string; price: number };

// 商品マスタを 60 秒キャッシュし、その後 5 分は古い値を返しながら裏で取り直す
const products = createAsyncCache<Product>({
  ttlMs: 60_000,
  staleMs: 300_000,
  maxEntries: 5_000,
  onError: (key, e) => console.warn(`[cache] refresh failed: ${key}`, e),
});

let dbQueries = 0;
const findProduct = async (key: string): Promise<Product> => {
  dbQueries++;
  return { id: key.replace('product:', ''), name: 'A4 コピー用紙', price: 550 };
};

// 同時に 100 件来ても、DB への問い合わせは 1 回
const many = await Promise.all(Array.from({ length: 100 }, () => products.get('product:p-1', findProduct)));
console.log(many.length, dbQueries); // 100 1

// 価格を更新したら消す（次の get で取り直す）
products.invalidate('product:p-1');
