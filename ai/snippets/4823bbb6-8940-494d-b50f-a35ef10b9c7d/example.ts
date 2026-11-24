import { explode, flatten, toRows, unflatten } from './jsonFlatten';

// API で受け取った注文（明細つき）
const order = { id: 'ORD-1', customer: { name: '山田商店', address: { pref: '東京都' } }, tags: ['urgent', 'gift'], lines: [{ sku: 'A-1', qty: 2 }, { sku: 'B-9', qty: 1 }] };

console.log(flatten(order, { arrays: 'join' }));
// { id, 'customer.name', 'customer.address.pref', tags: 'urgent;gift', 'lines[0].sku', ... }

// 明細ごとの行にして CSV にする（親の列はくり返す）
for (const row of explode(order, 'lines')) console.log(row);
// { id: 'ORD-1', 'customer.name': '山田商店', ..., 'lines#': 0, 'lines.sku': 'A-1', 'lines.qty': 2 }

// スプレッドシートで編集した列から、入れ子の JSON に戻す
console.log(unflatten({ id: 'ORD-2', 'customer.name': '鈴木', 'lines[0].sku': 'C-3' }));

// 形の違うレコードの列をそろえる
console.log(toRows([{ a: 1 }, { b: { c: 2 } }])); // { columns: ['a', 'b.c'], rows: [[1, null], [null, 2]] }
