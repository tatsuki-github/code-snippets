import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { Adapter, Row } from './multiTenant';

/**
 * multiTenant の Adapter を node:sqlite（Node.js 22.13 以上）で実装する。columns は「エンティティのキー → DB の列名」。
 * SQL に入る識別子（テーブル名・列名）は宣言したものだけで、値は常にプレースホルダー。null の条件は IS NULL に変換する。
 * 注意: node:sqlite は同期だが、この Adapter は multiTenant の契約に合わせて async。複数の文を 1 つのトランザクションにしたい処理
 * （文書とそのチャンクの同時登録など）は、await を挟めない transaction() の中で直接 SQL を書き、テナント条件を自分で付けること。
 */
export function sqliteTenantAdapter<T extends Row>(db: DatabaseSync, table: string, columns: Record<string, string>): Adapter<T> {
  if (!/^[a-z_]+$/.test(table) || !Object.values(columns).every((c) => /^[a-z_]+$/.test(c))) throw new RangeError('invalid table or column name');
  const col = (k: string) => {
    if (!Object.hasOwn(columns, k)) throw new RangeError(`unknown field: ${k}`);
    return columns[k]!;
  };
  const where = (w: Record<string, unknown>) => {
    const parts: string[] = [], vals: SQLInputValue[] = [];
    for (const [k, v] of Object.entries(w)) {
      if (v === null) parts.push(`${col(k)} IS NULL`);
      else (parts.push(`${col(k)} = ?`), vals.push(v as SQLInputValue));
    }
    return { sql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', vals };
  };
  const select = Object.entries(columns).map(([k, c]) => `${c} AS ${k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}`);
  const toEntity = (r: Record<string, unknown>) => Object.fromEntries(Object.keys(columns).map((k) => [k, r[k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)] ?? null])) as unknown as T;
  return {
    async find(w) {
      const q = where(w as Record<string, unknown>);
      return (db.prepare(`SELECT ${select.join(', ')} FROM ${table} ${q.sql}`).all(...q.vals) as Record<string, unknown>[]).map(toEntity);
    },
    async insert(row) {
      const keys = Object.keys(columns);
      db.prepare(`INSERT INTO ${table} (${keys.map(col).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map((k) => ((row as Record<string, unknown>)[k] ?? null) as SQLInputValue));
    },
    async update(w, patch) {
      const sets = Object.entries(patch as Record<string, unknown>);
      if (sets.length === 0) return 0;
      const q = where(w as Record<string, unknown>);
      return Number(db.prepare(`UPDATE ${table} SET ${sets.map(([k]) => `${col(k)} = ?`).join(', ')} ${q.sql}`).run(...sets.map(([, v]) => (v ?? null) as SQLInputValue), ...q.vals).changes);
    },
    async delete(w) {
      const q = where(w as Record<string, unknown>);
      return Number(db.prepare(`DELETE FROM ${table} ${q.sql}`).run(...q.vals).changes);
    },
  };
}
