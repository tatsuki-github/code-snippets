/**
 * d1Repository のテスト。偽の D1Database（SQL 文と bind の値を記録し、node:sqlite のメモリ DB で実際に実行する）に
 * 同梱のマイグレーション 0001_init.sql を流して、SQL・batch の原子性・ページング・制約違反の変換を確かめる。
 * 本物の D1 には接続しない（node:sqlite は Node.js 22.5 以上。実験的機能の警告が出る）。
 */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  D1ItemRepository,
  DuplicateItemError,
  InvalidCursorError,
  VersionConflictError,
  decodeCursor,
  encodeCursor,
  isForeignKeyError,
  isUniqueConstraintError,
} from './d1Repository';

type Call = { sql: string; binds: unknown[]; batch: number | null };

/** D1 の振る舞い（batch は 1 トランザクション・undefined は bind できない・エラーは D1_ERROR: 接頭辞）を真似る偽物。 */
class FakeD1 {
  readonly calls: Call[] = [];
  readonly sqlite = new DatabaseSync(':memory:');
  private batchNo = 0;

  constructor(schema: string) {
    this.sqlite.exec('PRAGMA foreign_keys = ON');
    this.sqlite.exec(schema);
  }

  prepare(sql: string) {
    return new FakeStatement(this, sql, []);
  }

  async batch(statements: FakeStatement[]) {
    const no = ++this.batchNo;
    this.sqlite.exec('BEGIN');
    try {
      const results = statements.map((s) => s.execute(no));
      this.sqlite.exec('COMMIT');
      return results;
    } catch (err) {
      this.sqlite.exec('ROLLBACK');
      throw err;
    }
  }

  asD1(): D1Database {
    return this as unknown as D1Database;
  }

  /** batch ごとの SQL（空白を詰めたもの） */
  batches(): string[][] {
    const map = new Map<number, string[]>();
    for (const c of this.calls) if (c.batch !== null) map.set(c.batch, [...(map.get(c.batch) ?? []), c.sql.replace(/\s+/g, ' ')]);
    return [...map.values()];
  }
}

class FakeStatement {
  constructor(
    private readonly db: FakeD1,
    readonly sql: string,
    readonly binds: unknown[],
  ) {}

  bind(...values: unknown[]) {
    for (const v of values) if (v === undefined) throw new Error("D1_TYPE_ERROR: Type 'undefined' not supported for value 'undefined'");
    return new FakeStatement(this.db, this.sql, values.map((v) => (typeof v === 'boolean' ? Number(v) : v)));
  }

  execute(batch: number | null) {
    this.db.calls.push({ sql: this.sql, binds: this.binds, batch });
    try {
      const st = this.db.sqlite.prepare(this.sql);
      const params = this.binds as (string | number | null)[];
      if (st.columns().length > 0) {
        const results = st.all(...params).map((r) => ({ ...r }));
        return { success: true, results, meta: { changes: 0, last_row_id: 0, duration: 0 } };
      }
      const info = st.run(...params);
      return { success: true, results: [], meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid), duration: 0 } };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`D1_ERROR: ${message}: SQLITE_CONSTRAINT`, { cause: err });
    }
  }

  async all() {
    return this.execute(null);
  }

  async run() {
    return this.execute(null);
  }

  async first(column?: string) {
    const row = this.execute(null).results[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return column ? (row[column] ?? null) : row;
  }
}

const schema = readFileSync(new URL('./0001_init.sql', import.meta.url), 'utf8');

describe('D1ItemRepository', () => {
  let db: FakeD1;
  let repo: D1ItemRepository;
  let seq: number;
  let tick: number;

  beforeEach(() => {
    db = new FakeD1(schema);
    seq = 0;
    tick = 0;
    const base = Date.parse('2026-01-01T00:00:00.000Z');
    repo = new D1ItemRepository(db.asD1(), {
      now: () => new Date(base + ++tick * 1000),
      newId: () => `id-${String(++seq).padStart(3, '0')}`,
    });
  });

  it('作成は item とタグを 1 つの batch で入れ、bind の値を記録できる', async () => {
    const item = await repo.create('u1', { name: 'ノート', tags: ['b', 'a', 'a', ' '] });
    expect(item).toMatchObject({ id: 'id-001', ownerId: 'u1', name: 'ノート', description: null, tags: ['a', 'b'], version: 1 });
    expect(db.batches()).toEqual([
      [
        'INSERT INTO items (id, owner_id, name, description, version, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)',
        'INSERT INTO item_tags (item_id, tag) VALUES (?1, ?2)',
        'INSERT INTO item_tags (item_id, tag) VALUES (?1, ?2)',
      ],
    ]);
    expect(db.calls[0]?.binds).toEqual(['id-001', 'u1', 'ノート', null, '2026-01-01T00:00:01.000Z']);
    expect(await repo.get('u1', item.id)).toEqual(item);
  });

  it('同名は DuplicateItemError で、batch 全体が取り消される（タグも残らない）', async () => {
    await repo.create('u1', { name: 'same' });
    await expect(repo.create('u1', { name: 'same', tags: ['x'] })).rejects.toBeInstanceOf(DuplicateItemError);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM item_tags').get()).toEqual({ n: 0 });
    await expect(repo.create('u2', { name: 'same' })).resolves.toMatchObject({ ownerId: 'u2' });
    expect(await repo.count('u1')).toBe(1);
  });

  it('batch の途中の失敗（CHECK 制約）でも先の文は取り消される', async () => {
    await expect(repo.create('u1', { name: 'x'.repeat(101) })).rejects.toThrow(/CHECK constraint failed/);
    expect(await repo.count('u1')).toBe(0);
  });

  it('get は他人の item を null にする', async () => {
    const item = await repo.create('u1', { name: 'a', tags: ['t'] });
    expect(await repo.get('u2', item.id)).toBeNull();
    expect(await repo.get('u1', 'missing')).toBeNull();
  });

  it('カーソルのページング（作成日時＋ID の順・最後のページは nextCursor が null）', async () => {
    for (let i = 0; i < 5; i++) await repo.create('u1', { name: `n${i}`, tags: i % 2 ? ['odd'] : [] });
    await repo.create('u2', { name: 'other' });
    const p1 = await repo.list('u1', { limit: 2 });
    const p2 = await repo.list('u1', { limit: 2, cursor: p1.nextCursor });
    const p3 = await repo.list('u1', { limit: 2, cursor: p2.nextCursor });
    expect([...p1.items, ...p2.items, ...p3.items].map((i) => i.name)).toEqual(['n0', 'n1', 'n2', 'n3', 'n4']);
    expect(p3.nextCursor).toBeNull();
    expect(p1.items[1]?.tags).toEqual(['odd']);
    // タグは json_each で 1 つの bind 値にまとめる
    const tagQuery = db.calls.filter((c) => c.sql.includes('json_each')).at(-1);
    expect(tagQuery?.binds).toEqual([JSON.stringify([p3.items[0]?.id])]);
    // 件数ちょうどなら空ページを作らない・limit は 1〜100 に丸める
    expect((await repo.list('u1', { limit: 5 })).nextCursor).toBeNull();
    expect((await repo.list('u1', { limit: 0 })).items).toHaveLength(1);
    expect(db.calls.at(-2)?.binds.at(-1)).toBe(2);
    await repo.list('u1', { limit: 1000 });
    expect(db.calls.at(-2)?.binds.at(-1)).toBe(101);
  });

  it('同じ時刻の行も ID で順序が決まる', async () => {
    const fixed = new D1ItemRepository(db.asD1(), { now: () => new Date('2026-02-01T00:00:00.000Z'), newId: () => `z-${++seq}` });
    for (let i = 0; i < 3; i++) await fixed.create('u3', { name: `s${i}` });
    const a = await fixed.list('u3', { limit: 1 });
    const b = await fixed.list('u3', { limit: 5, cursor: a.nextCursor });
    expect([...a.items, ...b.items].map((i) => i.name)).toEqual(['s0', 's1', 's2']);
  });

  it('不正なカーソルは InvalidCursorError', async () => {
    for (const c of ['!!', btoa('[1,2]'), btoa('["not-a-date","x"]'), btoa('{}')]) {
      await expect(repo.list('u1', { cursor: c })).rejects.toBeInstanceOf(InvalidCursorError);
    }
    const c = encodeCursor({ createdAt: '2026-01-01T00:00:00.000Z', id: 'a/b+c' });
    expect(c).not.toMatch(/[+/=]/);
    expect(decodeCursor(c)).toEqual({ createdAt: '2026-01-01T00:00:00.000Z', id: 'a/b+c' });
  });

  it('部分更新は渡した項目だけを変え、version を進める', async () => {
    const item = await repo.create('u1', { name: 'a', description: '説明', tags: ['x'] });
    const updated = await repo.update('u1', item.id, { name: 'b' });
    expect(updated).toMatchObject({ name: 'b', description: '説明', tags: ['x'], version: 2 });
    expect(updated?.updatedAt).not.toBe(item.updatedAt);
    expect((await repo.update('u1', item.id, { description: null, tags: ['y', 'z'] }))?.tags).toEqual(['y', 'z']);
    expect((await repo.get('u1', item.id))?.description).toBeNull();
  });

  it('楽観ロック: 版が古ければ VersionConflictError で、タグも変わらない', async () => {
    const item = await repo.create('u1', { name: 'a', tags: ['keep'] });
    await repo.update('u1', item.id, { name: 'b' }, { expectedVersion: 1 });
    await expect(repo.update('u1', item.id, { name: 'c', tags: ['lost'] }, { expectedVersion: 1 })).rejects.toBeInstanceOf(VersionConflictError);
    expect(await repo.get('u1', item.id)).toMatchObject({ name: 'b', tags: ['keep'], version: 2 });
    await expect(repo.update('u1', item.id, { tags: ['ok'] }, { expectedVersion: 2 })).resolves.toMatchObject({ tags: ['ok'], version: 3 });
  });

  it('他人の item の更新は null で、タグにも触れない', async () => {
    const item = await repo.create('u1', { name: 'a', tags: ['mine'] });
    expect(await repo.update('u2', item.id, { tags: ['hacked'] })).toBeNull();
    expect((await repo.get('u1', item.id))?.tags).toEqual(['mine']);
    expect(await repo.update('u1', 'missing', { name: 'x' }, { expectedVersion: 1 })).toBeNull();
  });

  it('更新で同名にすると DuplicateItemError（タグの置き換えも取り消される）', async () => {
    await repo.create('u1', { name: 'a' });
    const b = await repo.create('u1', { name: 'b', tags: ['old'] });
    await expect(repo.update('u1', b.id, { name: 'a', tags: ['new'] })).rejects.toBeInstanceOf(DuplicateItemError);
    expect((await repo.get('u1', b.id))?.tags).toEqual(['old']);
  });

  it('削除はタグも消える（ON DELETE CASCADE）', async () => {
    const item = await repo.create('u1', { name: 'a', tags: ['t'] });
    expect(await repo.delete('u2', item.id)).toBe(false);
    expect(await repo.delete('u1', item.id)).toBe(true);
    expect(await repo.delete('u1', item.id)).toBe(false);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM item_tags').get()).toEqual({ n: 0 });
  });

  it('タグの数・長さの上限', async () => {
    await expect(repo.create('u1', { name: 'a', tags: Array.from({ length: 21 }, (_, i) => `t${i}`) })).rejects.toBeInstanceOf(RangeError);
    await expect(repo.create('u1', { name: 'a', tags: ['x'.repeat(51)] })).rejects.toBeInstanceOf(RangeError);
  });

  it('制約違反の判定（cause の中も見る）', () => {
    expect(isUniqueConstraintError(new Error('D1_ERROR: UNIQUE constraint failed: items.owner_id, items.name: SQLITE_CONSTRAINT'))).toBe(true);
    expect(isUniqueConstraintError(new Error('wrapped', { cause: new Error('UNIQUE constraint failed: x') }))).toBe(true);
    expect(isUniqueConstraintError(new Error('D1_ERROR: no such table: items'))).toBe(false);
    expect(isUniqueConstraintError('UNIQUE constraint failed')).toBe(false);
    expect(isForeignKeyError(new Error('D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT'))).toBe(true);
  });

  it('偽の D1 も undefined の bind を拒否する（D1 と同じ）', () => {
    expect(() => db.prepare('SELECT 1').bind(undefined)).toThrow(/D1_TYPE_ERROR/);
  });
});
