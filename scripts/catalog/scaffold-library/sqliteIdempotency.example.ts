import { DatabaseSync } from 'node:sqlite';
import { IDEMPOTENCY_SQL, sqliteIdempotency } from './sqliteIdempotency';
import { transaction } from './sqliteDb';

const db = new DatabaseSync(':memory:');
db.exec(IDEMPOTENCY_SQL);
db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, total INTEGER NOT NULL)');
const idem = sqliteIdempotency(db);

// 注文 API: Idempotency-Key ヘッダーを必須にし、利用者 ID を scope にする
const place = (userId: string, key: string, body: { total: number }) =>
  idem.run(userId, key, JSON.stringify(body), () =>
    transaction(db, () => { // 入れ子でも安全(SAVEPOINT になる)
      const id = Number(db.prepare('INSERT INTO orders (total) VALUES (?)').run(body.total).lastInsertRowid);
      return { id, total: body.total };
    }));

console.log(place('u1', 'k1', { total: 1000 })); // { value: { id: 1, total: 1000 }, replayed: false }
console.log(place('u1', 'k1', { total: 1000 })); // { value: { id: 1, ... }, replayed: true }  ← 再送。注文は増えない
try { place('u1', 'k1', { total: 999 }); } catch (e) { console.log((e as Error).name); } // IdempotencyConflictError(別の内容で同じキー)
console.log(idem.purgeExpired()); // 期限切れの削除(定期実行)
