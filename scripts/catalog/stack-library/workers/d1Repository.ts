/**
 * Cloudflare D1 の型付きリポジトリ（items と item_tags）。prepare + bind、first / all / run、batch でのまとめ書き込み。
 *
 * - 読み取り: get は items と item_tags の 2 文を batch で 1 往復にまとめる。list は (created_at, id) のキーセット方式の
 *   カーソルでページングし、タグは json_each(?) で 1 つの bind 値にまとめて取る（D1 の bind 値の上限 100 個を超えない）。
 * - 書き込み: create / update は items とタグの文を batch で送る。D1 の batch は 1 つのトランザクションとして実行され、
 *   どれかが失敗すると全体が取り消される（トランザクション相当。BEGIN / COMMIT は D1 では書けない）。
 *   update のタグの文は「その所有者の item が存在するときだけ」効くよう EXISTS で条件をつける（他人の item のタグを触らない）。
 * - 楽観ロック: version 列。expectedVersion を渡すと WHERE version = ? で更新し、合わなければ VersionConflictError。
 * - 制約違反: UNIQUE(owner_id, name) は DuplicateItemError に変換する（isUniqueConstraintError でメッセージから判定）。
 *
 * 前提: マイグレーション 0001_init.sql（wrangler d1 migrations apply <DB 名>）。D1 は外部キーを既定で有効にしている。
 * 注意: D1 は undefined を bind できない（D1_TYPE_ERROR）ので、省略値は null にしてから渡す。1 文の結果は最大 100 MB・
 * 1 リクエストの実行時間にも上限があるので、大量の削除・移行は分割する。読み取りの整合性が要るなら db.withSession() を使う。
 */
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';

export type Item = {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  tags: string[];
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type CreateItemInput = { name: string; description?: string | null; tags?: string[] };
export type UpdateItemInput = { name?: string; description?: string | null; tags?: string[] };
export type Page<T> = { items: T[]; nextCursor: string | null };

type ItemRow = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  version: number;
  created_at: string;
  updated_at: string;
};
type TagRow = { item_id: string; tag: string };

export class DuplicateItemError extends Error {
  constructor(name: string) {
    super(`同じ名前の item がすでにある: ${name}`);
    this.name = 'DuplicateItemError';
  }
}

export class VersionConflictError extends Error {
  constructor() {
    super('他の更新が先に入った（version が一致しない）');
    this.name = 'VersionConflictError';
  }
}

export class InvalidCursorError extends Error {
  constructor() {
    super('cursor が不正');
    this.name = 'InvalidCursorError';
  }
}

export const MAX_PAGE_SIZE = 100;
export const MAX_TAGS = 20;

/** D1 / SQLite の UNIQUE 制約違反か（例: "D1_ERROR: UNIQUE constraint failed: items.owner_id, items.name: SQLITE_CONSTRAINT"）。 */
export function isUniqueConstraintError(err: unknown): boolean {
  return constraintMessage(err).includes('UNIQUE constraint failed');
}

/** 外部キー制約違反か。 */
export function isForeignKeyError(err: unknown): boolean {
  return constraintMessage(err).includes('FOREIGN KEY constraint failed');
}

function constraintMessage(err: unknown): string {
  const parts: string[] = [];
  for (let e: unknown = err, depth = 0; e instanceof Error && depth < 3; e = e.cause, depth++) parts.push(e.message);
  return parts.join(' | ');
}

export function encodeCursor(item: Pick<Item, 'createdAt' | 'id'>): string {
  return btoa(JSON.stringify([item.createdAt, item.id])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const json = atob(cursor.replace(/-/g, '+').replace(/_/g, '/'));
    const value: unknown = JSON.parse(json);
    if (Array.isArray(value) && value.length === 2 && value.every((v) => typeof v === 'string' && v.length > 0 && v.length <= 64)) {
      const [createdAt, id] = value as [string, string];
      if (!Number.isNaN(Date.parse(createdAt))) return { createdAt, id };
    }
  } catch {
    // 下で投げる
  }
  throw new InvalidCursorError();
}

const ITEM_COLUMNS = 'id, owner_id, name, description, version, created_at, updated_at';

function normalizeTags(tags: string[] | undefined): string[] {
  const out = [...new Set((tags ?? []).map((t) => t.trim()).filter(Boolean))];
  if (out.length > MAX_TAGS) throw new RangeError(`タグは ${MAX_TAGS} 個まで`);
  if (out.some((t) => t.length > 50)) throw new RangeError('タグは 50 文字まで');
  return out.sort();
}

function toItem(row: ItemRow, tags: string[]): Item {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description,
    tags,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type D1ItemRepositoryOptions = {
  /** 時刻（テストで固定する）。ISO 8601 の文字列で保存するので、並び順は文字列の比較で決まる。 */
  now?: () => Date;
  newId?: () => string;
};

export class D1ItemRepository {
  private readonly now: () => Date;
  private readonly newId: () => string;

  constructor(
    private readonly db: D1Database,
    options: D1ItemRepositoryOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.newId = options.newId ?? (() => crypto.randomUUID());
  }

  /** 1 件取得。なければ（他人のものも）null。 */
  async get(ownerId: string, id: string): Promise<Item | null> {
    const [itemRes, tagRes] = await this.db.batch<ItemRow | TagRow>([
      this.db.prepare(`SELECT ${ITEM_COLUMNS} FROM items WHERE id = ?1 AND owner_id = ?2`).bind(id, ownerId),
      this.db
        .prepare('SELECT t.item_id, t.tag FROM item_tags t JOIN items i ON i.id = t.item_id WHERE i.id = ?1 AND i.owner_id = ?2 ORDER BY t.tag')
        .bind(id, ownerId),
    ]);
    const row = itemRes?.results[0] as ItemRow | undefined;
    if (!row) return null;
    return toItem(row, (tagRes?.results as TagRow[] | undefined ?? []).map((t) => t.tag));
  }

  /** 作成日時の古い順に limit 件。cursor は前のページの nextCursor。 */
  async list(ownerId: string, options: { limit?: number; cursor?: string | null } = {}): Promise<Page<Item>> {
    const limit = Math.min(Math.max(Math.trunc(options.limit ?? 20), 1), MAX_PAGE_SIZE);
    const after = options.cursor ? decodeCursor(options.cursor) : null;
    const stmt = after
      ? this.db
          .prepare(
            `SELECT ${ITEM_COLUMNS} FROM items WHERE owner_id = ?1 AND (created_at > ?2 OR (created_at = ?2 AND id > ?3))
             ORDER BY created_at, id LIMIT ?4`,
          )
          .bind(ownerId, after.createdAt, after.id, limit + 1)
      : this.db.prepare(`SELECT ${ITEM_COLUMNS} FROM items WHERE owner_id = ?1 ORDER BY created_at, id LIMIT ?2`).bind(ownerId, limit + 1);
    const { results } = await stmt.all<ItemRow>();
    const rows = results.slice(0, limit);
    const tags = await this.tagsOf(rows.map((r) => r.id));
    const items = rows.map((r) => toItem(r, tags.get(r.id) ?? []));
    const last = items.at(-1);
    return { items, nextCursor: results.length > limit && last ? encodeCursor(last) : null };
  }

  /** 作成。同じ所有者に同名があれば DuplicateItemError。item とタグは 1 つの batch（全部入るか、何も入らないか）。 */
  async create(ownerId: string, input: CreateItemInput): Promise<Item> {
    const tags = normalizeTags(input.tags);
    const id = this.newId();
    const ts = this.now().toISOString();
    const statements: D1PreparedStatement[] = [
      this.db
        .prepare('INSERT INTO items (id, owner_id, name, description, version, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)')
        .bind(id, ownerId, input.name, input.description ?? null, ts),
      ...tags.map((tag) => this.db.prepare('INSERT INTO item_tags (item_id, tag) VALUES (?1, ?2)').bind(id, tag)),
    ];
    try {
      await this.db.batch(statements);
    } catch (err) {
      if (isUniqueConstraintError(err)) throw new DuplicateItemError(input.name);
      throw err;
    }
    return { id, ownerId, name: input.name, description: input.description ?? null, tags, version: 1, createdAt: ts, updatedAt: ts };
  }

  /**
   * 部分更新。渡した項目だけを変える（tags を渡すと置き換え）。なければ null、版が違えば VersionConflictError、同名なら DuplicateItemError。
   */
  async update(ownerId: string, id: string, patch: UpdateItemInput, options: { expectedVersion?: number } = {}): Promise<Item | null> {
    const { expectedVersion } = options;
    // ?1 = id, ?2 = owner, ?3 = expectedVersion（null なら版を見ない）。以降の番号は SET の値。
    const guard = 'id = ?1 AND owner_id = ?2 AND (?3 IS NULL OR version = ?3)';
    const base: (string | number | null)[] = [id, ownerId, expectedVersion ?? null];
    const statements: D1PreparedStatement[] = [];
    if (patch.tags !== undefined) {
      // タグの文は UPDATE より前に置き、更新前の状態（所有者・版）を条件にする。batch は 1 トランザクションなので、
      // 条件が合えば全部、合わなければ何も変わらない（他人の item や古い版のタグを触らない）。
      const owned = `EXISTS (SELECT 1 FROM items WHERE ${guard})`;
      statements.push(this.db.prepare(`DELETE FROM item_tags WHERE item_id = ?1 AND ${owned}`).bind(...base));
      for (const tag of normalizeTags(patch.tags)) {
        statements.push(this.db.prepare(`INSERT INTO item_tags (item_id, tag) SELECT ?1, ?4 WHERE ${owned}`).bind(...base, tag));
      }
    }
    const values: (string | null)[] = [];
    const sets: string[] = [];
    const set = (column: string, value: string | null) => {
      values.push(value);
      sets.push(`${column} = ?${base.length + values.length}`);
    };
    if (patch.name !== undefined) set('name', patch.name);
    if (patch.description !== undefined) set('description', patch.description);
    set('updated_at', this.now().toISOString());
    statements.push(this.db.prepare(`UPDATE items SET ${sets.join(', ')}, version = version + 1 WHERE ${guard}`).bind(...base, ...values));

    let changes = 0;
    try {
      const results = await this.db.batch(statements);
      changes = results.at(-1)?.meta.changes ?? 0;
    } catch (err) {
      if (isUniqueConstraintError(err) && patch.name !== undefined) throw new DuplicateItemError(patch.name);
      throw err;
    }
    if (changes === 0) {
      if (expectedVersion !== undefined && (await this.exists(ownerId, id))) throw new VersionConflictError();
      return null;
    }
    return this.get(ownerId, id);
  }

  /** 削除（タグは ON DELETE CASCADE）。消したら true。 */
  async delete(ownerId: string, id: string): Promise<boolean> {
    const res = await this.db.prepare('DELETE FROM items WHERE id = ?1 AND owner_id = ?2').bind(id, ownerId).run();
    return res.meta.changes > 0;
  }

  /** 所有者の件数（first の列名指定の例）。 */
  async count(ownerId: string): Promise<number> {
    return (await this.db.prepare('SELECT COUNT(*) AS n FROM items WHERE owner_id = ?1').bind(ownerId).first<number>('n')) ?? 0;
  }

  private async exists(ownerId: string, id: string): Promise<boolean> {
    return (await this.db.prepare('SELECT 1 AS ok FROM items WHERE id = ?1 AND owner_id = ?2').bind(id, ownerId).first('ok')) !== null;
  }

  private async tagsOf(ids: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (ids.length === 0) return map;
    const { results } = await this.db
      .prepare('SELECT item_id, tag FROM item_tags WHERE item_id IN (SELECT value FROM json_each(?1)) ORDER BY item_id, tag')
      .bind(JSON.stringify(ids))
      .all<TagRow>();
    for (const r of results) map.set(r.item_id, [...(map.get(r.item_id) ?? []), r.tag]);
    return map;
  }
}
