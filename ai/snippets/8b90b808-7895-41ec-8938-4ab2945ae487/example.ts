import { openSqlite, processOnce, transaction, withActor } from './sqliteDb';

const db = openSqlite('./data/app.db');
db.exec('CREATE TABLE IF NOT EXISTS webhook_events (source TEXT NOT NULL, event_id TEXT NOT NULL, received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (source, event_id))');

// 同期処理だけをトランザクションに入れる（外部 API 呼び出しはコミット後に行う）
transaction(db, () => db.prepare('UPDATE accounts SET balance = balance - 100 WHERE id = 1').run());

// 監査ログの操作者を設定して更新（audit_log.sql のトリガーが actor を記録する）
withActor(db, 'user:42', () => db.prepare("UPDATE orders SET status = 'paid' WHERE id = 1").run());

// Webhook を 1 回だけ処理: 再送されたら { first: false }
const r = processOnce(db, 'stripe', 'evt_123', () => 'handled');
console.log(r.first);
