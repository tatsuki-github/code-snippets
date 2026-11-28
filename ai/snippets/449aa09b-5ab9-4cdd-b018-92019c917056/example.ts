import { DataLoader } from './dataLoader';

// 注文 100 件それぞれの顧客を取る → 顧客テーブルへの問い合わせは 1 回（WHERE id IN (...)）
const customers = new DataLoader<string, { id: string; name: string }>(async (ids) => {
  console.log('SELECT ... WHERE id IN', ids);
  const rows = ids.map((id) => ({ id, name: `顧客 ${id}` })); // 実際は DB から一括取得し、ids の順に並べ直す
  return rows;
});

const orders = Array.from({ length: 100 }, (_, i) => ({ id: i, customerId: `c${i % 10}` }));
const withCustomer = await Promise.all(orders.map(async (o) => ({ ...o, customer: await customers.load(o.customerId) })));
console.log(withCustomer.length); // 問い合わせは 10 件のユニークな ID に対して 1 回だけ
