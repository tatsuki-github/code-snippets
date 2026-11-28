import type { Container, Database, SqlQuerySpec } from '@azure/cosmos';
import { describe, expect, it, vi } from 'vitest';
import {
  buildChunkContainerDefinition, buildVectorQuery, cosmosChunkId, deleteDocumentChunks, ensureChunkContainer, searchChunks, upsertChunks,
  type CosmosChunk,
} from './cosmosVectorStore';

/** 偽の Container（呼び出しを記録し、用意した結果を返す）。 */
function fakeContainer(rows: Record<string, unknown>[] = []) {
  const queries: { spec: SqlQuerySpec; options: { partitionKey?: unknown } }[] = [];
  const upserted: Record<string, unknown>[] = [];
  const deleted: [string, string][] = [];
  const container = {
    items: {
      query: (spec: SqlQuerySpec, options: { partitionKey?: unknown }) => {
        queries.push({ spec, options });
        return { fetchAll: async () => ({ resources: rows, requestCharge: 4.5 }) };
      },
      upsert: vi.fn(async (doc: Record<string, unknown>) => {
        upserted.push(doc);
        await new Promise((r) => setTimeout(r, 1));
        return { requestCharge: 10 };
      }),
    },
    item: (id: string, pk: string) => ({ delete: async () => void deleted.push([id, pk]) }),
  } as unknown as Container;
  return { container, queries, upserted, deleted };
}
const chunk = (i: number, dims = 3): CosmosChunk => ({ id: cosmosChunkId('docs/手順.md', i), tenantId: 't1', docId: 'docs/手順.md', chunkIndex: i, title: '手順', content: `本文${i}`, embedding: Array(dims).fill(0.1) });

describe('buildChunkContainerDefinition', () => {
  it('パーティション キー・ベクトルの方針・索引を定義し、ベクトルは通常の索引から外す', () => {
    const def = buildChunkContainerDefinition({ id: 'rag-chunks', dimensions: 1536 });
    expect(def.partitionKey).toEqual({ paths: ['/tenantId'] });
    expect(def.vectorEmbeddingPolicy?.vectorEmbeddings).toEqual([{ path: '/embedding', dataType: 'float32', dimensions: 1536, distanceFunction: 'cosine' }]);
    expect(def.indexingPolicy?.vectorIndexes).toEqual([{ path: '/embedding', type: 'diskANN' }]);
    expect(def.indexingPolicy?.excludedPaths).toContainEqual({ path: '/embedding/*' });
    expect(buildChunkContainerDefinition({ id: 'x', dimensions: 3, indexType: 'quantizedFlat' }).indexingPolicy?.vectorIndexes?.[0]?.type).toBe('quantizedFlat');
  });
  it('flat は 505 次元まで、不正なパスや次元は拒否する', () => {
    expect(() => buildChunkContainerDefinition({ id: 'x', dimensions: 1536, indexType: 'flat' })).toThrow('505');
    expect(() => buildChunkContainerDefinition({ id: 'x', dimensions: 0 })).toThrow(RangeError);
    expect(() => buildChunkContainerDefinition({ id: 'x', dimensions: 3, embeddingPath: '/a b' })).toThrow(RangeError);
  });
  it('ensureChunkContainer は createIfNotExists に定義を渡す', async () => {
    const createIfNotExists = vi.fn(async (def: unknown) => ({ container: { id: (def as { id: string }).id } }));
    const c = await ensureChunkContainer({ containers: { createIfNotExists } } as unknown as Database, { id: 'rag-chunks', dimensions: 3 });
    expect(c.id).toBe('rag-chunks');
    expect(createIfNotExists.mock.calls[0]![0]).toMatchObject({ vectorEmbeddingPolicy: { vectorEmbeddings: [{ dimensions: 3 }] } });
  });
});

describe('buildVectorQuery', () => {
  it('値はすべてパラメーターにし、TOP だけ検証済みの整数を埋め込む', () => {
    const spec = buildVectorQuery({ tenantId: "t1' OR 1=1 --", embedding: [0.1, 0.2], topK: 3 });
    expect(spec.query).toBe(
      'SELECT TOP 3 c.id, c.docId, c.chunkIndex, c.title, c.content, c.url, c.headings, VectorDistance(c.embedding, @embedding) AS score FROM c WHERE c.tenantId = @tenantId ORDER BY VectorDistance(c.embedding, @embedding)',
    );
    expect(spec.parameters).toEqual([{ name: '@embedding', value: [0.1, 0.2] }, { name: '@tenantId', value: "t1' OR 1=1 --" }]);
    expect(spec.query).not.toContain('OR 1=1');
  });
  it('docId と minScore（類似度 > しきい値）で絞れる', () => {
    const spec = buildVectorQuery({ tenantId: 't1', embedding: [1], docId: 'd1', minScore: 0.3 });
    expect(spec.query).toContain('WHERE c.tenantId = @tenantId AND c.docId = @docId AND VectorDistance(c.embedding, @embedding) > @minScore ORDER BY');
    expect(spec.parameters).toContainEqual({ name: '@minScore', value: 0.3 });
  });
  it('topK・tenantId・embedding・minScore の誤りは拒否する', () => {
    expect(() => buildVectorQuery({ tenantId: 't', embedding: [1], topK: 1.5 })).toThrow(RangeError);
    expect(() => buildVectorQuery({ tenantId: '', embedding: [1] })).toThrow(RangeError);
    expect(() => buildVectorQuery({ tenantId: 't', embedding: [Number.NaN] })).toThrow(RangeError);
    expect(() => buildVectorQuery({ tenantId: 't', embedding: [1], minScore: 5 })).toThrow(RangeError);
  });
});

describe('searchChunks / upsertChunks / deleteDocumentChunks', () => {
  it('検索はテナントのパーティション キーを付けて実行し、RU を返す', async () => {
    const f = fakeContainer([{ id: 'a', docId: 'd1', chunkIndex: 0, title: 'VPN', content: '手順', score: 0.82 }]);
    const r = await searchChunks(f.container, { tenantId: 't1', embedding: [1, 0] });
    expect(r).toEqual({ hits: [{ id: 'a', docId: 'd1', chunkIndex: 0, title: 'VPN', content: '手順', score: 0.82 }], requestCharge: 4.5 });
    expect(f.queries[0]!.options.partitionKey).toBe('t1');
  });
  it('upsert は件数分を並列数の上限内で送り、updatedAt を補い、RU を合計する', async () => {
    const f = fakeContainer();
    const r = await upsertChunks(f.container, Array.from({ length: 5 }, (_, i) => chunk(i)), { dimensions: 3, concurrency: 2 });
    expect(r).toEqual({ upserted: 5, requestCharge: 50 });
    expect(f.upserted.map((d) => d.chunkIndex).sort()).toEqual([0, 1, 2, 3, 4]);
    expect(typeof f.upserted[0]!.updatedAt).toBe('string');
    expect(cosmosChunkId('docs/手順.md', 1)).not.toMatch(/[/\\?#]/);
  });
  it('次元数・id の文字・空のテナントは送る前に拒否する', async () => {
    const f = fakeContainer();
    await expect(upsertChunks(f.container, [chunk(0, 4)], { dimensions: 3 })).rejects.toThrow('次元数');
    await expect(upsertChunks(f.container, [{ ...chunk(0), id: 'a/b' }], { dimensions: 3 })).rejects.toThrow('id');
    await expect(upsertChunks(f.container, [{ ...chunk(0), tenantId: '' }], { dimensions: 3 })).rejects.toThrow('tenantId');
    expect(f.upserted).toHaveLength(0);
  });
  it('文書のチャンクをテナントのパーティション内で探して消す', async () => {
    const f = fakeContainer([{ id: 'a' }, { id: 'b' }]);
    expect(await deleteDocumentChunks(f.container, 't1', 'd1')).toBe(2);
    expect(f.queries[0]!.spec.parameters).toEqual([{ name: '@tenantId', value: 't1' }, { name: '@docId', value: 'd1' }]);
    expect(f.deleted).toEqual([['a', 't1'], ['b', 't1']]);
  });
});
