import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { describe, expect, it, vi } from 'vitest';
import {
  EMBEDDING_DIMENSIONS, buildDeleteStaleChunks, buildSearchChunks, buildUpsertChunks, ragChunkId, ragChunks, searchChunks, upsertChunks,
  type AnyPgDb, type NewRagChunk,
} from './pgvectorStore';

// DB に接続しない drizzle（.toSQL() で文を確かめる）
const db = drizzle.mock() as unknown as AnyPgDb;
const vec = (v = 0.1) => Array(EMBEDDING_DIMENSIONS).fill(v);
const row = (i: number, over: Partial<NewRagChunk> = {}): NewRagChunk => ({ id: ragChunkId('t1', 'doc', i), tenantId: 't1', docId: 'doc', chunkIndex: i, title: '手順', content: `本文${i}`, embedding: vec(), ...over });

describe('ragChunks の定義', () => {
  it('vector 列・HNSW（vector_cosine_ops）・テナントの索引を持つ', () => {
    const cfg = getTableConfig(ragChunks);
    expect(cfg.name).toBe('rag_chunks');
    expect(cfg.columns.find((c) => c.name === 'embedding')?.getSQLType()).toBe(`vector(${EMBEDDING_DIMENSIONS})`);
    const hnsw = cfg.indexes.find((i) => i.config.name === 'rag_chunks_embedding_hnsw')!;
    expect(hnsw.config.method).toBe('hnsw');
    expect(hnsw.config.with).toEqual({ m: 16, ef_construction: 64 });
    expect(cfg.indexes.find((i) => i.config.name === 'rag_chunks_tenant_doc_chunk')?.config.unique).toBe(true);
  });
  it('マイグレーション SQL は拡張の作成から始まり、同じ索引を作る', () => {
    const ddl = readFileSync(join(import.meta.dirname, 'pgvectorStore.sql'), 'utf8');
    expect(ddl.indexOf('CREATE EXTENSION IF NOT EXISTS vector')).toBeLessThan(ddl.indexOf('CREATE TABLE'));
    expect(ddl).toContain(`vector(${EMBEDDING_DIMENSIONS})`);
    expect(ddl).toMatch(/USING hnsw \("embedding" vector_cosine_ops\)/);
  });
});

describe('upsert / delete の SQL', () => {
  it('INSERT ... ON CONFLICT (id) DO UPDATE で埋め込みと本文を上書きする', () => {
    const q = buildUpsertChunks(db, [row(0)]).toSQL();
    expect(q.sql).toMatch(/^insert into "rag_chunks"/);
    expect(q.sql).toContain('on conflict ("id") do update set');
    expect(q.sql).toContain('"embedding" = excluded.embedding');
    expect(q.sql).toContain('"updated_at" = now()');
    // vector はドライバーへ '[0.1,0.1,...]' の文字列で渡る（パラメーター化され SQL に埋め込まれない）
    expect(q.params).toContain(`[${vec().join(',')}]`);
  });
  it('再取り込みで減ったチャンクだけを消す', () => {
    const q = buildDeleteStaleChunks(db, 't1', 'doc', 3).toSQL();
    expect(q.sql).toBe('delete from "rag_chunks" where ("rag_chunks"."tenant_id" = $1 and "rag_chunks"."doc_id" = $2 and "rag_chunks"."chunk_index" >= $3)');
    expect(q.params).toEqual(['t1', 'doc', 3]);
  });
  it('upsertChunks は検証してから batchSize ごとにトランザクションで送る', async () => {
    const executed: number[] = [];
    // insert().values().onConflictDoUpdate() を記録するだけの偽トランザクション
    const tx = { insert: () => ({ values: (v: NewRagChunk[]) => ({ onConflictDoUpdate: async () => void executed.push(v.length) }) }) };
    const fakeDb = { transaction: vi.fn(async (fn: (t: unknown) => Promise<void>) => fn(tx)) } as unknown as AnyPgDb;
    expect(await upsertChunks(fakeDb, [row(0), row(1), row(2)], { batchSize: 2 })).toBe(3);
    expect(executed).toEqual([2, 1]);
    await expect(upsertChunks(fakeDb, [row(0, { embedding: [1, 2] })])).rejects.toThrow('次元数');
    await expect(upsertChunks(fakeDb, [row(0, { tenantId: '' })])).rejects.toThrow('tenantId');
    await expect(upsertChunks(fakeDb, [row(0, { embedding: [...vec().slice(1), Number.NaN] })])).rejects.toThrow('数値でない');
    expect(await upsertChunks(fakeDb, [])).toBe(0);
  });
});

describe('近傍検索の SQL', () => {
  it('tenant_id で絞り、<=> の昇順で topK 件を取り、類似度を 1 - 距離で返す', () => {
    const q = buildSearchChunks(db, { tenantId: 't1', embedding: vec(0.5), topK: 3 }).toSQL();
    expect(q.sql).toContain('1 - ("rag_chunks"."embedding" <=> $1)');
    expect(q.sql).toContain('where "rag_chunks"."tenant_id" = $2');
    expect(q.sql).toMatch(/order by "rag_chunks"\."embedding" <=> \$3 asc limit \$4$/);
    expect(q.params).toEqual([JSON.stringify(vec(0.5)), 't1', JSON.stringify(vec(0.5)), 3]);
  });
  it('docId と minSimilarity（距離 < 1 - 類似度）を足せる', () => {
    const q = buildSearchChunks(db, { tenantId: 't1', embedding: [1, 0], docId: 'd1', minSimilarity: 0.3 }).toSQL();
    expect(q.sql).toContain('"rag_chunks"."doc_id" = $3');
    expect(q.sql).toContain('("rag_chunks"."embedding" <=> $4) < $5');
    expect(q.params).toContain(0.7);
    expect(() => buildSearchChunks(db, { tenantId: 't1', embedding: [1], minSimilarity: 2 })).toThrow(RangeError);
  });
  it('tenantId・topK・embedding の誤りは拒否する', () => {
    expect(() => buildSearchChunks(db, { tenantId: '', embedding: [1] })).toThrow(RangeError);
    expect(() => buildSearchChunks(db, { tenantId: 't', embedding: [1], topK: 101 })).toThrow(RangeError);
    expect(() => buildSearchChunks(db, { tenantId: 't', embedding: [Number.POSITIVE_INFINITY] })).toThrow(RangeError);
  });
  it('hnsw の設定はトランザクション内で SET LOCAL し、iterativeScan では類似度順に並べ直す', async () => {
    const sets: string[] = [];
    const tx = {
      execute: async (s: { queryChunks: { value: string[] }[] }) => void sets.push(s.queryChunks.map((c) => c.value.join('')).join('')),
      select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: async () => [{ id: 'a', score: 0.5 }, { id: 'b', score: 0.9 }] }) }) }) }),
    };
    const fakeDb = { transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(tx) } as unknown as AnyPgDb;
    const rows = await searchChunks(fakeDb, { tenantId: 't1', embedding: [1] }, { efSearch: 100, iterativeScan: true });
    expect(sets).toEqual(['SET LOCAL hnsw.ef_search = 100', 'SET LOCAL hnsw.iterative_scan = relaxed_order']);
    expect(rows.map((r) => r.id)).toEqual(['b', 'a']);
    await expect(searchChunks(fakeDb, { tenantId: 't1', embedding: [1] }, { efSearch: 1.5 })).rejects.toThrow(RangeError);
  });
});
