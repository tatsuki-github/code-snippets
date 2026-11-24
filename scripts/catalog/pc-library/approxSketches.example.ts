import { BloomFilter, CountMinSketch, HyperLogLog, TopK } from './approxSketches';

// アクセスログからの日次集計（1 億行でもメモリは数十 KB〜数 MB で一定）
const uu = new HyperLogLog(14); // 16 KB・誤差 約 0.8%
const pages = new TopK(10);
const perPage = new CountMinSketch(0.0001, 0.01);
const seenOrders = new BloomFilter(1_000_000, 0.001);

for (let i = 0; i < 200_000; i++) {
  const user = `user-${i % 50_000}`;
  const page = `/items/${i % 37 === 0 ? 'sale' : i % 1000}`;
  uu.add(user);
  pages.add(page);
  perPage.add(page);
}
console.log('ユニークユーザー（約）', uu.count()); // ≈ 50000
console.log('人気ページ', pages.top().slice(0, 3));
console.log('/items/sale の閲覧数（以上）', perPage.estimate('/items/sale'));

// 取り込みの重複チェック: false なら確実に初めて
console.log(seenOrders.has('ORD-1'), seenOrders.add('ORD-1').has('ORD-1')); // false true

// 時間ごとの HyperLogLog を足し合わせて日次のユニーク数にする（ユーザー ID を保存しなくてよい）
const morning = new HyperLogLog(14).add('a').add('b');
const evening = new HyperLogLog(14).add('b').add('c');
console.log(morning.merge(evening).count()); // 3
