import { OrderedApplier, acceptIfNewer } from './sequenceGate';

// 注文イベントが 1, 3, 2 の順に届いても、1 → 2 → 3 の順に適用する
const gate = new OrderedApplier<string>();
const log: string[] = [];
for (const [seq, name] of [[1, '作成'], [3, '発送'], [2, '支払い'], [2, '支払い（再送）']] as const) {
  console.log(seq, gate.handle('order-1', seq, name, (p) => log.push(p)).status);
}
console.log(log); // ['作成', '支払い', '発送']

console.log(acceptIfNewer(5, 5), acceptIfNewer(5, 6)); // false true（状態の同期は新しい版だけ）
