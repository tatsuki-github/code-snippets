import { DatabaseSync } from 'node:sqlite';
import { migrate, planMigrations, type Migration } from './sqliteMigrations';

// 一度適用したマイグレーションは書き換えず、変更は新しい version を足す
const migrations: Migration[] = [
  { version: 1, name: 'create_customers', up: `CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE)` },
  { version: 2, name: 'add_customers_kana', up: `ALTER TABLE customers ADD COLUMN kana TEXT` },
  {
    version: 3,
    name: 'normalize_emails',
    // SQL で書きにくいデータ移行は関数で（同じトランザクションで実行される）
    up: (db) => {
      const rows = db.prepare('SELECT id, email FROM customers WHERE email IS NOT NULL').all() as { id: number; email: string }[];
      const update = db.prepare('UPDATE customers SET email = ? WHERE id = ?');
      for (const r of rows) update.run(r.email.trim().toLowerCase(), r.id);
    },
  },
];

const db = new DatabaseSync(':memory:');
console.log(planMigrations(db, migrations).pending.map((m) => m.name)); // デプロイ前の確認
console.log(migrate(db, migrations)); // { applied: [1, 2, 3] }
console.log(migrate(db, migrations)); // { applied: [] }（2 回目は何もしない）
