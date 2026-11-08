import type { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openSqlite } from './lib/sqliteDb';
import { DEFAULT_RULES } from './pricing';

/** 初期の査定ルール(版 1)を入れる。以降の変更は管理者が新しい版として登録する。 */
export function seedRules(db: DatabaseSync, now = new Date()) {
  if (db.prepare('SELECT 1 FROM rulesets LIMIT 1').get()) return;
  db.prepare('INSERT INTO rulesets (version, rules, created_by, created_at) VALUES (1, ?, 0, ?)').run(JSON.stringify(DEFAULT_RULES), now.toISOString());
}
/** 初回だけスキーマを適用する。本格運用ではマイグレーションツールへ置き換える。 */
export function openDb(path: string, schemaDir: string): DatabaseSync {
  const db = openSqlite(path);
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get()) {
    for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(schemaDir, f), 'utf8'));
  }
  seedRules(db);
  return db;
}
