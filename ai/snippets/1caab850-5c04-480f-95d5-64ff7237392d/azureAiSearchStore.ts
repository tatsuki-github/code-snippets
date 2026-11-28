/**
 * Azure AI Search を RAG のベクトルストアにする（@azure/search-documents 13）。
 * - インデックス定義: id（キー）・tenantId（filterable）・docId・title / content（日本語アナライザー ja.microsoft）・url・embedding
 *   （Collection(Edm.Single)・次元数・HNSW / cosine のプロファイル）。セマンティック ランカーの構成は任意。
 * - 投入: mergeOrUploadDocuments を最大 batchSize 件（既定 500・上限 1,000）ずつ。一部だけ失敗した結果（207）も見落とさず例外にする。
 * - 検索: テキスト（BM25）+ ベクトル（kNN）のハイブリッド（RRF で統合）。semantic を指定すると再ランク付け（Basic 以上・有効化と従量課金が必要）。
 *   テナントの絞り込みは OData の $filter（tenantId eq '...'）で必ず付け、ベクトル側も preFilter で先に絞る。値の ' は '' にエスケープする。
 * 認証: 既定は Microsoft Entra ID（DefaultAzureCredential・キーなし）。サービスの「API アクセス制御」を RBAC（または両方）にし、
 *   投入する ID に Search Index Data Contributor、検索だけなら Search Index Data Reader、インデックス作成に Search Service Contributor を付ける。
 *   AZURE_SEARCH_API_KEY があればキーで認証する（管理キーはサーバーだけに置く）。
 */
import { AzureKeyCredential, SearchClient, SearchIndexClient, type SearchIndex, type SearchOptions } from '@azure/search-documents';
import { DefaultAzureCredential, type TokenCredential } from '@azure/identity';

/** インデックスの 1 件（1 チャンク）。 */
export interface SearchChunk {
  /** キー。英数字・_・-・= だけ（chunkKey で作る）。 */
  id: string;
  tenantId: string;
  docId: string;
  chunkIndex: number;
  title: string;
  content: string;
  url?: string | null;
  /** 見出しの階層。 */
  headings?: string[];
  updatedAt?: Date;
  embedding: number[];
}

export interface ChunkIndexOptions {
  name: string;
  dimensions: number;
  /** 日本語なら ja.microsoft（既定）か ja.lucene。 */
  analyzer?: string;
  /** セマンティック ランカーの構成名（付けると semanticSearch を定義する）。 */
  semanticConfigurationName?: string;
  /** HNSW のパラメーター（既定 m=4, efConstruction=400, efSearch=500）。 */
  hnsw?: { m?: number; efConstruction?: number; efSearch?: number };
}

export const VECTOR_PROFILE = 'rag-hnsw-profile';
export const VECTOR_ALGORITHM = 'rag-hnsw';

/** ベクトル フィールド付きのインデックス定義を作る。 */
export function buildChunkIndex(o: ChunkIndexOptions): SearchIndex {
  if (!/^[a-z0-9][a-z0-9-]{0,127}$/.test(o.name) || o.name.includes('--') || o.name.endsWith('-')) throw new RangeError(`インデックス名が不正です（英小文字・数字・ハイフン）: ${o.name}`);
  if (!Number.isInteger(o.dimensions) || o.dimensions < 2 || o.dimensions > 4096) throw new RangeError('dimensions は 2〜4096 の整数');
  const analyzerName = o.analyzer ?? 'ja.microsoft';
  return {
    name: o.name,
    fields: [
      { name: 'id', type: 'Edm.String', key: true, filterable: true },
      { name: 'tenantId', type: 'Edm.String', filterable: true, facetable: false, searchable: false },
      { name: 'docId', type: 'Edm.String', filterable: true, searchable: false },
      { name: 'chunkIndex', type: 'Edm.Int32', filterable: true, sortable: true },
      { name: 'title', type: 'Edm.String', searchable: true, analyzerName },
      { name: 'content', type: 'Edm.String', searchable: true, analyzerName },
      { name: 'url', type: 'Edm.String', searchable: false },
      { name: 'headings', type: 'Collection(Edm.String)', searchable: true, analyzerName },
      { name: 'updatedAt', type: 'Edm.DateTimeOffset', filterable: true, sortable: true },
      // ベクトルは検索結果に返さない（hidden）。stored は既定 true（mergeOrUpload の部分更新で消えないように）
      { name: 'embedding', type: 'Collection(Edm.Single)', searchable: true, hidden: true, vectorSearchDimensions: o.dimensions, vectorSearchProfileName: VECTOR_PROFILE },
    ],
    vectorSearch: {
      algorithms: [{ name: VECTOR_ALGORITHM, kind: 'hnsw', parameters: { metric: 'cosine', m: o.hnsw?.m ?? 4, efConstruction: o.hnsw?.efConstruction ?? 400, efSearch: o.hnsw?.efSearch ?? 500 } }],
      profiles: [{ name: VECTOR_PROFILE, algorithmConfigurationName: VECTOR_ALGORITHM }],
    },
    ...(o.semanticConfigurationName
      ? {
          semanticSearch: {
            defaultConfigurationName: o.semanticConfigurationName,
            configurations: [{ name: o.semanticConfigurationName, prioritizedFields: { titleField: { name: 'title' }, contentFields: [{ name: 'content' }], keywordsFields: [{ name: 'headings' }] } }],
          },
        }
      : {}),
  };
}

/** インデックスを作成・更新する（次元数やアナライザーの変更は既存のインデックスに適用できない＝作り直しになる）。 */
export async function ensureChunkIndex(indexClient: Pick<SearchIndexClient, 'createOrUpdateIndex'>, o: ChunkIndexOptions): Promise<SearchIndex> {
  return indexClient.createOrUpdateIndex(buildChunkIndex(o));
}

export interface SearchConnection {
  /** https://<service>.search.windows.net */
  endpoint: string;
  indexName: string;
  credential?: TokenCredential;
  /** 指定（または環境変数 AZURE_SEARCH_API_KEY）があればキー認証。 */
  apiKey?: string;
}

function credentialOf(c: SearchConnection) {
  if (!/^https:\/\/[a-z0-9-]+\.search\.(windows\.net|azure\.us|azure\.cn)\/?$/.test(c.endpoint)) throw new Error(`Azure AI Search のエンドポイントの形式が不正です: ${c.endpoint}`);
  const key = c.apiKey ?? process.env.AZURE_SEARCH_API_KEY;
  return key ? new AzureKeyCredential(key) : (c.credential ?? new DefaultAzureCredential());
}
/** 検索・投入用のクライアント（アプリで 1 つを使い回す）。 */
export function createChunkSearchClient(c: SearchConnection): SearchClient<SearchChunk> {
  return new SearchClient<SearchChunk>(c.endpoint, c.indexName, credentialOf(c));
}
/** インデックス管理用のクライアント。 */
export function createChunkIndexClient(c: Omit<SearchConnection, 'indexName'>): SearchIndexClient {
  return new SearchIndexClient(c.endpoint, credentialOf({ ...c, indexName: '' }));
}

/** OData の文字列リテラルの中身をエスケープする（' → ''）。 */
export function escapeODataString(value: string): string {
  return value.replace(/'/g, "''");
}
/** テナントの絞り込み（必要なら追加の条件を and でつなぐ）。 */
export function tenantFilter(tenantId: string, extra?: string): string {
  if (!tenantId) throw new RangeError('tenantId が空です');
  const base = `tenantId eq '${escapeODataString(tenantId)}'`;
  return extra ? `${base} and (${extra})` : base;
}
/** 任意の文字列からキーに使える値を作る（base64url。同じ入力なら同じキー）。 */
export function chunkKey(tenantId: string, docId: string, chunkIndex: number): string {
  return Buffer.from(`${tenantId}\u0000${docId}\u0000${chunkIndex}`, 'utf8').toString('base64url');
}

export class SearchIndexingError extends Error {
  constructor(readonly failed: { key: string; statusCode: number; errorMessage?: string }[]) {
    super(`Azure AI Search への投入で ${failed.length} 件が失敗しました（例: ${failed[0]?.key} ${failed[0]?.statusCode} ${failed[0]?.errorMessage ?? ''}）`);
    this.name = 'SearchIndexingError';
  }
}

type DocClient = Pick<SearchClient<SearchChunk>, 'mergeOrUploadDocuments' | 'search' | 'deleteDocuments'>;

/** チャンクをまとめて投入する（同じ id は上書き）。 */
export async function upsertSearchChunks(client: Pick<DocClient, 'mergeOrUploadDocuments'>, chunks: SearchChunk[], o: { dimensions?: number; batchSize?: number; abortSignal?: AbortSignal } = {}): Promise<{ succeeded: number }> {
  const batchSize = o.batchSize ?? 500;
  if (batchSize < 1 || batchSize > 1000) throw new RangeError('batchSize は 1〜1000（1 要求の上限は 1,000 件・16 MB）');
  for (const c of chunks) {
    if (!/^[A-Za-z0-9_\-=]{1,1024}$/.test(c.id)) throw new RangeError(`キーに使えない文字があります: ${c.id}（chunkKey で作る）`);
    if (!c.tenantId) throw new RangeError(`tenantId が空です: ${c.id}`);
    if (o.dimensions && c.embedding.length !== o.dimensions) throw new RangeError(`次元数が違います: ${c.id}（${c.embedding.length} ≠ ${o.dimensions}）`);
  }
  let succeeded = 0;
  const failed: { key: string; statusCode: number; errorMessage?: string }[] = [];
  for (let i = 0; i < chunks.length; i += batchSize) {
    const r = await client.mergeOrUploadDocuments(chunks.slice(i, i + batchSize), { abortSignal: o.abortSignal });
    for (const x of r.results) {
      if (x.succeeded) succeeded++;
      else failed.push({ key: x.key, statusCode: x.statusCode, errorMessage: x.errorMessage });
    }
  }
  if (failed.length) throw new SearchIndexingError(failed);
  return { succeeded };
}

export interface HybridQuery {
  tenantId: string;
  /** 検索文（BM25 側）。空ならベクトルだけ。 */
  text: string;
  /** 検索文の埋め込み（インデックスと同じモデル・次元）。 */
  embedding: number[];
  /** 返す件数（既定 5・最大 50）。 */
  topK?: number;
  /** ベクトル側の候補数（既定 50。topK より大きくすると RRF の精度が上がる）。 */
  kNearest?: number;
  /** 追加の OData 条件（docId eq '...' など。値は escapeODataString で）。 */
  filter?: string;
  /** セマンティック ランカーの構成名（指定時だけ使う）。 */
  semanticConfigurationName?: string;
  abortSignal?: AbortSignal;
}

export interface SearchHit {
  id: string;
  docId: string;
  title: string;
  content: string;
  url?: string;
  headings: string[];
  /** RRF のスコア（ハイブリッドでは値の大きさに意味はなく、順位だけ）。 */
  score: number;
  /** セマンティック ランカーのスコア（0〜4）。 */
  rerankerScore?: number;
}

const SELECT = ['id', 'docId', 'title', 'content', 'url', 'headings'] as const;

/** ハイブリッド検索（テキスト + ベクトル、任意でセマンティック再ランク）。テナントで必ず絞る。 */
export async function hybridSearch(client: Pick<DocClient, 'search'>, q: HybridQuery): Promise<SearchHit[]> {
  const topK = q.topK ?? 5;
  if (!Number.isInteger(topK) || topK < 1 || topK > 50) throw new RangeError('topK は 1〜50 の整数');
  if (!q.embedding.length) throw new RangeError('embedding が空です');
  const base: SearchOptions<SearchChunk, (typeof SELECT)[number]> = {
    filter: tenantFilter(q.tenantId, q.filter),
    top: topK,
    select: SELECT,
    vectorSearchOptions: {
      queries: [{ kind: 'vector', vector: q.embedding, fields: ['embedding'], kNearestNeighborsCount: Math.max(topK, q.kNearest ?? 50) }],
      // 先にテナントで絞ってから近傍を探す（後で絞ると件数が足りなくなる）
      filterMode: 'preFilter',
    },
    abortSignal: q.abortSignal,
  };
  const options: SearchOptions<SearchChunk, (typeof SELECT)[number]> = q.semanticConfigurationName
    ? { ...base, queryType: 'semantic', semanticSearchOptions: { configurationName: q.semanticConfigurationName, errorMode: 'partial' } }
    : base;
  const res = await client.search(q.text.trim() || '*', options);
  const hits: SearchHit[] = [];
  for await (const r of res.results) {
    const d = r.document;
    hits.push({ id: d.id, docId: d.docId, title: d.title, content: d.content, url: d.url ?? undefined, headings: d.headings ?? [], score: r.score, rerankerScore: r.rerankerScore });
    if (hits.length >= topK) break;
  }
  return hits;
}

/** 文書の再取り込み前などに、その文書のチャンクを消す（テナントで絞ってからキーで削除）。 */
export async function deleteDocumentChunks(client: Pick<DocClient, 'search' | 'deleteDocuments'>, tenantId: string, docId: string): Promise<number> {
  const res = await client.search('*', { filter: tenantFilter(tenantId, `docId eq '${escapeODataString(docId)}'`), select: ['id'] as const, top: 1000 });
  const ids: string[] = [];
  for await (const r of res.results) ids.push(r.document.id);
  if (!ids.length) return 0;
  await client.deleteDocuments('id', ids);
  return ids.length;
}
