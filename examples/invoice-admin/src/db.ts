import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** SQLite を開き、初回だけスキーマ（スニペットの SQL）を適用する。本格運用ではマイグレーションツールへ置き換える。 */
export function openDb(path: string, schemaDir: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (!has) {
    for (const f of ['rbac_schema.sql', 'billing_schema.sql']) db.exec(readFileSync(join(schemaDir, f), 'utf8'));
  }
  return db;
}

/** BEGIN IMMEDIATE で書き込みロックを先に取り、失敗時はロールバックする。 */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
