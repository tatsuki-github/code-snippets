/**
 * SQLite のマイグレーション実行（node:sqlite・外部ライブラリなし）
 *
 * - マイグレーションは { version, name, up } の配列。version の昇順に、未適用のものだけを 1 件ずつトランザクションで適用する
 * - 適用済みの記録（schema_migrations）に SQL の SHA-256 を残し、適用後に SQL を書き換えたら起動時にエラーで止める（環境ごとに DB がずれるのを防ぐ）
 * - 途中で失敗したらその 1 件を巻き戻し、それ以前の適用は残す。失敗したマイグレーションの version と原因を返す
 * - BEGIN IMMEDIATE で書き込みロックを取るので、同じ DB に複数のプロセスが同時に起動しても二重に適用しない
 * - up に関数を渡すと、SQL では書けないデータ移行（JSON の変換など）もトランザクションの中で実行できる
 * - plan() で「何が適用されるか」を実行せずに確認できる（デプロイ前の確認・CI 用）
 */

import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export interface Migration {
  version: number;
  name: string;
  /** SQL 文字列（複数文可）か、db を受け取る関数 */
  up: string | ((db: DatabaseSync) => void);
}

export interface MigrationRecord {
  version: number;
  name: string;
  checksum: string;
  applied_at: string;
}

export class MigrationError extends Error {
  constructor(message: string, readonly version?: number, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'MigrationError';
  }
}

const checksumOf = (m: Migration) => createHash('sha256').update(typeof m.up === 'string' ? m.up.replace(/\r\n/g, '\n').trim() : `fn:${m.up.toString()}`).digest('hex');

function validate(migrations: Migration[]) {
  const seen = new Set<number>();
  for (const m of migrations) {
    if (!Number.isInteger(m.version) || m.version < 1) throw new MigrationError(`version は 1 以上の整数: ${m.version}`);
    if (seen.has(m.version)) throw new MigrationError(`version が重複しています: ${m.version}`, m.version);
    seen.add(m.version);
  }
  return [...migrations].sort((a, b) => a.version - b.version);
}

const ensureTable = (db: DatabaseSync, table: string) =>
  db.exec(`CREATE TABLE IF NOT EXISTS ${table} (version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at TEXT NOT NULL)`);

export interface MigrateOptions {
  table?: string;
  /** 適用済みの SQL が変わっていても止めない（本番では使わない） */
  allowChanged?: boolean;
  now?: () => Date;
}

/** 適用済みと未適用を比べる（DB は変更しない。記録用の表も作らない） */
export function planMigrations(db: DatabaseSync, migrations: Migration[], { table = 'schema_migrations', allowChanged = false }: MigrateOptions = {}) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) throw new MigrationError(`不正な表名: ${table}`);
  const sorted = validate(migrations);
  const exists = db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(table);
  const applied = exists ? (db.prepare(`SELECT version, name, checksum, applied_at FROM ${table} ORDER BY version`).all() as unknown as MigrationRecord[]) : [];
  const byVersion = new Map(sorted.map((m) => [m.version, m]));
  const changed = applied.filter((r) => byVersion.has(r.version) && byVersion.get(r.version)!.up && checksumOf(byVersion.get(r.version)!) !== r.checksum).map((r) => r.version);
  const unknown = applied.filter((r) => !byVersion.has(r.version)).map((r) => r.version);
  if (changed.length && !allowChanged) throw new MigrationError(`適用済みのマイグレーションが変更されています: ${changed.join(', ')}`, changed[0]);
  const appliedSet = new Set(applied.map((r) => r.version));
  const pending = sorted.filter((m) => !appliedSet.has(m.version));
  const latest = applied.length ? applied[applied.length - 1]!.version : 0;
  // 適用済みより古い version が後から追加された（ブランチの合流など）
  const outOfOrder = pending.filter((m) => m.version < latest).map((m) => m.version);
  return { applied, pending, changed, unknown, outOfOrder };
}

/** 未適用のマイグレーションを順に適用する */
export function migrate(db: DatabaseSync, migrations: Migration[], opts: MigrateOptions = {}) {
  const table = opts.table ?? 'schema_migrations';
  const now = opts.now ?? (() => new Date());
  planMigrations(db, migrations, opts); // 表名・重複・変更の検査を先に行う
  ensureTable(db, table);
  const done: number[] = [];
  for (;;) {
    db.exec('BEGIN IMMEDIATE'); // 書き込みロックを取ってから、改めて未適用を読む（同時起動で二重適用しない）
    let current: Migration | undefined;
    try {
      const { pending } = planMigrations(db, migrations, opts);
      current = pending[0];
      if (!current) {
        db.exec('COMMIT');
        break;
      }
      if (typeof current.up === 'string') db.exec(current.up);
      else current.up(db);
      db.prepare(`INSERT INTO ${table} (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)`).run(current.version, current.name, checksumOf(current), now().toISOString());
      db.exec('COMMIT');
      done.push(current.version);
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // すでに巻き戻っている（SQL 側で ROLLBACK された）場合
      }
      if (e instanceof MigrationError) throw e;
      throw new MigrationError(`マイグレーション ${current?.version} (${current?.name}) に失敗しました: ${e instanceof Error ? e.message : String(e)}`, current?.version, { cause: e });
    }
  }
  return { applied: done };
}
