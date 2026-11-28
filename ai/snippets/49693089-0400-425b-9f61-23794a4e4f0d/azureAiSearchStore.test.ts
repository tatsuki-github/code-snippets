import type { SearchClient } from '@azure/search-documents';
import { describe, expect, it, vi } from 'vitest';
import {
  SearchIndexingError, buildChunkIndex, chunkKey, createChunkSearchClient, deleteDocumentChunks, ensureChunkIndex, escapeODataString,
  hybridSearch, tenantFilter, upsertSearchChunks, type SearchChunk,
} from './azureAiSearchStore';

type Client = SearchClient<SearchChunk>;
/** 偽の SearchClient（呼び出しを記録し、用意した結果を返す）。 */
function fakeClient(o: { hits?: Partial<SearchChunk>[]; failKeys?: string[] } = {}) {
  const search = vi.fn(async (_text?: string, _opts?: unknown) => ({
    results: (async function* () {
      let i = 0;
      for (const d of o.hits ?? []) yield { score: 1 / ++i, rerankerScore: 3.2, document: d };
    })(),
  }));
  const mergeOrUploadDocuments = vi.fn(async (docs: SearchChunk[]) => ({
    results: docs.map((d) => (o.failKeys?.includes(d.id) ? { key: d.id, succeeded: false, statusCode: 400, errorMessage: 'bad vector' } : { key: d.id, succeeded: true, statusCode: 201 })),
  }));
  const deleteDocuments = vi.fn(async () => ({ results: [] }));
  const client = { search, mergeOrUploadDocuments, deleteDocuments } as unknown as Client;
  return { client, search, mergeOrUploadDocuments, deleteDocuments };
}
const chunk = (i: number, dims = 3): SearchChunk => ({ id: chunkKey('t1', 'doc', i), tenantId: 't1', docId: 'doc', chunkIndex: i, title: '手順', content: `本文${i}`, embedding: Array(dims).fill(0.1) });

describe('buildChunkIndex', () => {
  it('HNSW（cosine）のベクトル フィールドと filterable な tenantId を定義する', async () => {
    const idx = buildChunkIndex({ name: 'rag-chunks', dimensions: 1536 });
    const f = Object.fromEntries(idx.fields.map((x) => [x.name, x]));
    expect(f.id).toMatchObject({ key: true });
    expect(f.tenantId).toMatchObject({ filterable: true, searchable: false });
    expect(f.content).toMatchObject({ searchable: true, analyzerName: 'ja.microsoft' });
    expect(f.embedding).toMatchObject({ type: 'Collection(Edm.Single)', vectorSearchDimensions: 1536, vectorSearchProfileName: 'rag-hnsw-profile', hidden: true });
    expect(idx.vectorSearch?.algorithms?.[0]).toMatchObject({ kind: 'hnsw', parameters: { metric: 'cosine' } });
    expect(idx.vectorSearch?.profiles?.[0]).toEqual({ name: 'rag-hnsw-profile', algorithmConfigurationName: 'rag-hnsw' });
    expect(idx.semanticSearch).toBeUndefined();
    const sem = buildChunkIndex({ name: 'rag-chunks', dimensions: 3, semanticConfigurationName: 'default' });
    expect(sem.semanticSearch?.configurations?.[0]?.prioritizedFields.contentFields).toEqual([{ name: 'content' }]);
    const createOrUpdateIndex = vi.fn(async (i: unknown) => i);
    await ensureChunkIndex({ createOrUpdateIndex } as never, { name: 'rag-chunks', dimensions: 3 });
    expect(createOrUpdateIndex).toHaveBeenCalledOnce();
  });

  it('不正な名前・次元数は拒否する', () => {
    expect(() => buildChunkIndex({ name: 'RAG_Index', dimensions: 3 })).toThrow(RangeError);
    expect(() => buildChunkIndex({ name: 'rag', dimensions: 0 })).toThrow(RangeError);
  });
});

describe('OData のエスケープとキー', () => {
  it("' を '' にしてテナント条件を作り、注入を防ぐ", () => {
    expect(escapeODataString("o'reilly")).toBe("o''reilly");
    expect(tenantFilter("t1' or tenantId ne '")).toBe("tenantId eq 't1'' or tenantId ne '''");
    expect(tenantFilter('t1', "docId eq 'd'")).toBe("tenantId eq 't1' and (docId eq 'd')");
    expect(() => tenantFilter('')).toThrow(RangeError);
  });
  it('chunkKey はキーに使える文字だけで、同じ入力なら同じ値', () => {
    const k = chunkKey('テナント/1', 'docs/手順.md', 3);
    expect(k).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(chunkKey('テナント/1', 'docs/手順.md', 3)).toBe(k);
    expect(chunkKey('a', 'b', 1)).not.toBe(chunkKey('a', 'b', 2));
  });
});

describe('upsertSearchChunks', () => {
  it('batchSize ごとに mergeOrUploadDocuments を呼ぶ', async () => {
    const f = fakeClient();
    const r = await upsertSearchChunks(f.client, Array.from({ length: 5 }, (_, i) => chunk(i)), { batchSize: 2, dimensions: 3 });
    expect(r.succeeded).toBe(5);
    expect(f.mergeOrUploadDocuments.mock.calls.map((c) => c[0].length)).toEqual([2, 2, 1]);
  });
  it('一部の失敗（207）も SearchIndexingError にする', async () => {
    const f = fakeClient({ failKeys: [chunk(1).id] });
    const err = await upsertSearchChunks(f.client, [chunk(0), chunk(1)]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SearchIndexingError);
    expect((err as SearchIndexingError).failed).toEqual([{ key: chunk(1).id, statusCode: 400, errorMessage: 'bad vector' }]);
  });
  it('次元数の違い・キーの文字・空のテナントは送る前に拒否する', async () => {
    const f = fakeClient();
    await expect(upsertSearchChunks(f.client, [chunk(0, 4)], { dimensions: 3 })).rejects.toThrow('次元数');
    await expect(upsertSearchChunks(f.client, [{ ...chunk(0), id: 'doc#0' }])).rejects.toThrow('キー');
    await expect(upsertSearchChunks(f.client, [{ ...chunk(0), tenantId: '' }])).rejects.toThrow('tenantId');
    await expect(upsertSearchChunks(f.client, [chunk(0)], { batchSize: 1001 })).rejects.toThrow(RangeError);
    expect(f.mergeOrUploadDocuments).not.toHaveBeenCalled();
  });
});

describe('hybridSearch', () => {
  it('テキスト + ベクトルで、テナントの filter と preFilter を付けて検索する', async () => {
    const f = fakeClient({ hits: [{ id: 'k1', docId: 'd1', title: 'VPN', content: '手順', url: null, headings: ['手順'] }] });
    const hits = await hybridSearch(f.client, { tenantId: 't1', text: 'VPN 設定', embedding: [0.1, 0.2, 0.3], topK: 3 });
    expect(hits).toEqual([{ id: 'k1', docId: 'd1', title: 'VPN', content: '手順', url: undefined, headings: ['手順'], score: 1, rerankerScore: 3.2 }]);
    const [text, opts] = f.search.mock.calls[0]! as [string, Record<string, unknown>];
    expect(text).toBe('VPN 設定');
    expect(opts).toMatchObject({
      filter: "tenantId eq 't1'",
      top: 3,
      vectorSearchOptions: { filterMode: 'preFilter', queries: [{ kind: 'vector', vector: [0.1, 0.2, 0.3], fields: ['embedding'], kNearestNeighborsCount: 50 }] },
    });
    expect(opts.select).not.toContain('embedding');
    expect(opts.queryType).toBeUndefined();
  });
  it('semantic を指定したときだけ queryType: semantic にし、空のテキストは * にする', async () => {
    const f = fakeClient();
    await hybridSearch(f.client, { tenantId: 't1', text: ' ', embedding: [1], semanticConfigurationName: 'default', filter: "docId eq 'd'" });
    const [text, opts] = f.search.mock.calls[0]! as [string, Record<string, unknown>];
    expect(text).toBe('*');
    expect(opts).toMatchObject({ queryType: 'semantic', semanticSearchOptions: { configurationName: 'default' }, filter: "tenantId eq 't1' and (docId eq 'd')" });
  });
  it('topK・embedding・tenantId の誤りは拒否する', async () => {
    const f = fakeClient();
    await expect(hybridSearch(f.client, { tenantId: 't', text: 'x', embedding: [1], topK: 0 })).rejects.toThrow(RangeError);
    await expect(hybridSearch(f.client, { tenantId: 't', text: 'x', embedding: [] })).rejects.toThrow(RangeError);
    await expect(hybridSearch(f.client, { tenantId: '', text: 'x', embedding: [1] })).rejects.toThrow(RangeError);
  });
});

describe('deleteDocumentChunks / createChunkSearchClient', () => {
  it('テナントと docId で絞ったキーだけを削除する', async () => {
    const f = fakeClient({ hits: [{ id: 'k1' }, { id: 'k2' }] });
    expect(await deleteDocumentChunks(f.client, 't1', "d'1")).toBe(2);
    expect((f.search.mock.calls[0]![1] as { filter: string }).filter).toBe("tenantId eq 't1' and (docId eq 'd''1')");
    expect(f.deleteDocuments).toHaveBeenCalledWith('id', ['k1', 'k2']);
  });
  it('エンドポイントの形式を確かめる', () => {
    expect(() => createChunkSearchClient({ endpoint: 'http://example.com', indexName: 'x', apiKey: 'k' })).toThrow('エンドポイント');
    expect(createChunkSearchClient({ endpoint: 'https://my-search.search.windows.net', indexName: 'rag-chunks', apiKey: 'k' }).indexName).toBe('rag-chunks');
  });
});
