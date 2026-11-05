import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { Entity, ListQuery, Repository } from './crudResource';
import { HttpError } from './httpApp';

/**
 * node:sqlite 用の汎用 Repository（crudResource.ts と組み合わせる）。
 * columns で「エンティティのキー → DB 列」を宣言する。SQL に入る列名はすべてここで宣言したものだけ（入力値は常にプレースホルダー）。
 * 行の id は INTEGER PRIMARY KEY、version は INTEGER 列（楽観ロック）を前提とする。
 */
export type SqliteRepoOptions<T extends Entity> = {
  table: string;
  /** エンティティのキー → DB 列名（id と version は含めない）。 */
  columns: Record<string, string>;
  /** DB の値 → エンティティの値（JSON 列の展開、0/1 → boolean など）。 */
  decode?: (key: string, value: unknown) => unknown;
  /** エンティティの値 → DB の値（配列 → JSON 文字列、boolean → 0/1 など）。 */
  encode?: (key: string, value: unknown) => SQLInputValue;
  /** 作成・更新の前に値を正規化・検証する（不正なら HttpError(422) を投げる）。 */
  normalize?: (data: Record<string, unknown>) => Record<string, unknown>;
  /** 一覧の q パラメーター（部分一致）の対象列。filterable に 'q' を含めたときに有効。 */
  searchColumns?: readonly string[];
  /** 一覧の既定の並び順（SQL 断片。固定文字列のみ）。 */
  defaultOrder?: string;
  /** 制約違反時のメッセージ。 */
  messages?: { unique?: string; foreignKey?: string };
};

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export function sqliteRepository<T extends Entity>(db: DatabaseSync, o: SqliteRepoOptions<T>): Repository<T> {
  if (!/^[a-z_]+$/.test(o.table) || !Object.values(o.columns).every((c) => /^[a-z_]+$/.test(c))) throw new RangeError('invalid table or column name');
  const keys = Object.keys(o.columns);
  const toEntity = (row: Record<string, unknown>): T => {
    const e: Record<string, unknown> = { id: String(row.id), version: row.version as number };
    for (const k of keys) e[k] = o.decode ? o.decode(k, row[o.columns[k]!]) : row[o.columns[k]!];
    return e as unknown as T;
  };
  const enc = (k: string, v: unknown): SQLInputValue => (o.encode ? o.encode(k, v) : (v as SQLInputValue));
  const wrap = <R>(fn: () => R): R => {
    try {
      return fn();
    } catch (e) {
      const msg = (e as Error).message;
      if (/UNIQUE/.test(msg)) throw new HttpError(409, o.messages?.unique ?? '既に登録されています', 'conflict');
      if (/FOREIGN KEY/.test(msg)) throw new HttpError(409, o.messages?.foreignKey ?? '関連するデータがあるため操作できません', 'in_use');
      throw e;
    }
  };
  const byId = (id: string) => db.prepare(`SELECT * FROM ${o.table} WHERE id = ?`).get(Number(id)) as Record<string, unknown> | undefined;

  return {
    async list({ limit, offset, sort, filter }: ListQuery) {
      const where: string[] = [];
      const args: SQLInputValue[] = [];
      for (const [k, val] of Object.entries(filter)) {
        if (k === 'q') {
          if (!o.searchColumns?.length) continue;
          where.push(`(${o.searchColumns.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(' OR ')})`);
          args.push(...o.searchColumns.map(() => `%${escapeLike(val)}%`));
        } else if (o.columns[k]) {
          where.push(`${o.columns[k]} = ?`);
          args.push(enc(k, val));
        }
      }
      const sql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
      const order = sort && o.columns[sort.field] ? `ORDER BY ${o.columns[sort.field]} ${sort.desc ? 'DESC' : 'ASC'}, id` : `ORDER BY ${o.defaultOrder ?? 'id'}`;
      const total = (db.prepare(`SELECT count(*) AS n FROM ${o.table}${sql}`).get(...args) as { n: number }).n;
      const rows = db.prepare(`SELECT * FROM ${o.table}${sql} ${order} LIMIT ? OFFSET ?`).all(...args, limit, offset) as Record<string, unknown>[];
      return { items: rows.map(toEntity), total };
    },
    async get(id) {
      const r = byId(id);
      return r ? toEntity(r) : null;
    },
    async create(data) {
      const d = o.normalize ? o.normalize({ ...data }) : (data as Record<string, unknown>);
      const ks = keys.filter((k) => d[k] !== undefined);
      return wrap(() => {
        const r = db.prepare(`INSERT INTO ${o.table} (${ks.map((k) => o.columns[k]).join(', ')}) VALUES (${ks.map(() => '?').join(', ')})`).run(...ks.map((k) => enc(k, d[k])));
        return toEntity(byId(String(r.lastInsertRowid))!);
      });
    },
    async update(id, data, expectedVersion) {
      if (!byId(id)) return null;
      const d = o.normalize ? o.normalize({ ...data }) : (data as Record<string, unknown>);
      const ks = keys.filter((k) => d[k] !== undefined);
      // version の照合と更新を 1 文で行う。0 行なら他者が先に更新している
      const set = [...ks.map((k) => `${o.columns[k]} = ?`), 'version = version + 1'].join(', ');
      const r = wrap(() => db.prepare(`UPDATE ${o.table} SET ${set} WHERE id = ? AND version = ?`).run(...ks.map((k) => enc(k, d[k])), Number(id), expectedVersion));
      return r.changes === 0 ? 'conflict' : toEntity(byId(id)!);
    },
    async delete(id) {
      return wrap(() => db.prepare(`DELETE FROM ${o.table} WHERE id = ?`).run(Number(id)).changes > 0);
    },
  };
}
