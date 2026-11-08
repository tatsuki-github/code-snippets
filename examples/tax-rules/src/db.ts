import type { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openSqlite } from './lib/sqliteDb';

/** 現行制度の初期値(出典つき)。初回だけ投入する。以降の改正は「提案 → 承認」の経路でのみ追加する。 */
const SEED = [
  { kind: 'consumption', validFrom: '2014-04-01', value: { standard: 8, reduced: 8, rounding: 'floor' }, source: '消費税率 8%' },
  { kind: 'consumption', validFrom: '2019-10-01', value: { standard: 10, reduced: 8, rounding: 'floor' }, source: '消費税率 10%・軽減税率 8%' },
  { kind: 'insurance', validFrom: '2025-03-01', value: { health: 991, pension: 1830 }, source: '協会けんぽ(例): 健康保険料率 9.91%・厚生年金 18.30%' },
];
export function seedParams(db: DatabaseSync, now = new Date()) {
  if (db.prepare('SELECT 1 FROM params LIMIT 1').get()) return;
  for (const p of SEED) db.prepare('INSERT INTO params (kind, valid_from, value, source, created_at) VALUES (?, ?, ?, ?, ?)').run(p.kind, p.validFrom, JSON.stringify(p.value), p.source, now.toISOString());
}
/** 初回だけスキーマを適用する。本格運用ではマイグレーションツールへ置き換える。 */
export function openDb(path: string, schemaDir: string): DatabaseSync {
  const db = openSqlite(path);
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get()) {
    for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(schemaDir, f), 'utf8'));
  }
  seedParams(db);
  return db;
}
