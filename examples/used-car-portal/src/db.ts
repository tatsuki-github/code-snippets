import type { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openSqlite } from './lib/sqliteDb';

/** 初回だけスキーマを適用する(スニペットの SQL → 案件固有の SQL の順)。本格運用ではマイグレーションツールへ置き換える。 */
export function openDb(path: string, schemaDir: string): DatabaseSync {
  const db = openSqlite(path);
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get()) {
    for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(schemaDir, f), 'utf8'));
  }
  return db;
}
