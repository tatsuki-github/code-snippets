import { dedupeRows, groupBy, inferSchema, joinRows, pivot, sortRows } from './tableOps';

const orders = [
  { id: 1, user: 'u1', item: 'りんご', amount: 120 },
  { id: 2, user: 'u2', item: 'みかん', amount: 80 },
  { id: 3, user: 'u1', item: 'みかん', amount: 80 },
  { id: 4, user: 'u9', item: 'りんご', amount: 120 }, // 該当する顧客がいない
];
const users = [{ user: 'u1', name: '田中' }, { user: 'u2', name: '鈴木' }, { user: 'u3', name: '佐藤' }];

console.log(joinRows(orders, users, { on: 'user', how: 'left' })); // 結合（inner / left / right / full。null のキーは一致しない）
console.log(groupBy(orders, ['user'], { 件数: { op: 'count' }, 合計: { op: 'sum', col: 'amount' } }));
console.log(pivot(orders, { index: ['user'], columns: 'item', values: 'amount', agg: 'sum', fill: 0 })); // 縦持ち → 横持ち
console.log(sortRows(orders, [{ key: 'amount', dir: 'desc' }, 'id']));
console.log(dedupeRows(orders, { by: ['item', 'amount'] }));
console.log(inferSchema([{ zip: '0123456', n: '10', d: '2026-01-31' }, { zip: '1000001', n: '2.5', d: '2026-02-30' }])); // 先頭 0 の郵便番号は文字列、2/30 は日付でない
