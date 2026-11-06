import { DatabaseSync } from 'node:sqlite';

/** node:sqlite（Node.js 22.13 以上）の接続設定・トランザクション・監査用の操作者設定・Webhook の 1 回だけ処理。すべて同期処理で、await を挟まない関数だけを渡すこと。 */

/** 接続を開き、WAL・外部キー・ロック待ちを設定する。 */
export function openSqlite(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return db;
}

/** BEGIN IMMEDIATE で書き込みロックを先に取る（読んでから書く処理の競合を防ぐ）。例外ならロールバック。fn は同期関数のみ。 */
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

/**
 * audit_log.sql のトリガーが記録する操作者（app_context.actor）を設定して fn を実行する。
 * node:sqlite は同期なので、fn の実行中に他のリクエストの書き込みが混ざらない。fn 内で await してはいけない。
 */
export function withActor<T>(db: DatabaseSync, actor: string, fn: () => T): T {
  db.prepare('UPDATE app_context SET actor = ? WHERE id = 1').run(actor);
  try {
    return fn();
  } finally {
    db.prepare('UPDATE app_context SET actor = NULL WHERE id = 1').run();
  }
}

/**
 * Webhook など「同じイベントが再送・重複して届く」処理を 1 回だけ実行する。
 * events テーブル（source, event_id が主キー）への記録と fn を同じトランザクションで行うため、fn が失敗すれば記録も戻り、再送で再処理できる。
 * 戻り値: 初回なら { first: true, value }、処理済みなら { first: false }。
 */
export function processOnce<T>(db: DatabaseSync, source: string, eventId: string, fn: () => T, table = 'webhook_events'): { first: true; value: T } | { first: false } {
  if (!/^[a-z_]+$/.test(table)) throw new RangeError('invalid table name');
  return transaction(db, () => {
    const r = db.prepare(`INSERT OR IGNORE INTO ${table} (source, event_id) VALUES (?, ?)`).run(source, eventId);
    return r.changes === 0 ? { first: false as const } : { first: true as const, value: fn() };
  });
}
