import type { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openSqlite } from './lib/sqliteDb';
import { EVENT_STORE_SQL } from './lib/eventStore';

/** 初回だけスキーマを適用する(スニペットの SQL → イベント保存層 → 案件固有の SQL の順)。本格運用ではマイグレーションツールへ置き換える。 */
export function openDb(path: string, schemaDir: string): DatabaseSync {
  const db = openSqlite(path);
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get()) {
    db.exec(readFileSync(join(schemaDir, 'rbac_schema.sql'), 'utf8'));
    db.exec(EVENT_STORE_SQL);
    db.exec(readFileSync(join(schemaDir, 'app_schema.sql'), 'utf8'));
  }
  return db;
}
