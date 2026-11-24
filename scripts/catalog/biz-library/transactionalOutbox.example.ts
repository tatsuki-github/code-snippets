import { DatabaseSync } from 'node:sqlite';
import { createOutbox } from './transactionalOutbox';

const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL)');
const outbox = createOutbox(db, { maxAttempts: 8 });

// 注文の確定と「確定メールを送る」イベントを同じトランザクションで保存する
function confirmOrder(orderId: string) {
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO orders (id, status) VALUES (?, ?)').run(orderId, 'confirmed');
    outbox.enqueue('order.confirmed', { orderId, email: 'buyer@example.com' }, { aggregateId: orderId });
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK'); // 注文もイベントも残らない
    throw e;
  }
}
confirmOrder('ord_1001');

// 別のプロセス（または定期実行）でリレーを回す
const result = await outbox.relayOnce('relay-1', async (event) => {
  // 受け取り側が重複を除けるよう、event.id を冪等キーとして送る
  await fetch('https://hooks.example.com/orders', { method: 'POST', headers: { 'idempotency-key': event.id, 'content-type': 'application/json' }, body: JSON.stringify(event.payload) }).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  });
});
console.log(result, outbox.stats()); // 送信先に届かなければ retry（あとで再試行）
