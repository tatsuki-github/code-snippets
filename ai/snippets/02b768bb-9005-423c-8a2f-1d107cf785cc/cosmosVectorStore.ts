/**
 * Azure Cosmos DB for NoSQL を RAG のベクトルストアにする（@azure/cosmos 4.10）。
 * - コンテナー定義: vectorEmbeddingPolicy（パス・次元数・float32・cosine）と indexingPolicy.vectorIndexes（diskANN / quantizedFlat / flat）。
 *   ベクトルのパスは通常の索引から外す（excludedPaths）。外さないと書き込みの RU と遅延が大きく増える。
 *   ベクトルの方針（次元数・距離関数）はコンテナー作成時に決まり、後から変えられない（変えるなら新しいコンテナーに移す）。
 * - パーティション キーは /tenantId。検索は WHERE c.tenantId = @tenantId と partitionKey の両方で絞り、他テナントの文書を読まない。
 * - 検索: SELECT TOP n ... VectorDistance(c.embedding, @embedding) AS score ... ORDER BY VectorDistance(...)。
 *   cosine の VectorDistance は類似度（1 に近いほど似ている）を返し、ORDER BY は類似度の高い順になる（ASC / DESC は書けない）。
 *   値はすべてパラメーターで渡す。TOP だけはパラメーターにできないので検証済みの整数を埋め込む。
 * 前提: アカウントで「Vector Search for NoSQL API」の機能を有効にしておく（NoSQL のみ。MongoDB vCore とは別物）。
 */
import {
  VectorEmbeddingDataType, VectorEmbeddingDistanceFunction, VectorIndexType,
  type Container, type ContainerDefinition, type Database, type SqlQuerySpec,
} from '@azure/cosmos';

export interface CosmosChunk {
  /** パーティション（テナント）内で一意。/ \ ? # は使えない。 */
  id: string;
  tenantId: string;
  docId: string;
  chunkIndex: number;
  title: string;
  content: string;
  url?: string;
  headings?: string[];
  embedding: number[];
  updatedAt?: string;
}

export type CosmosVectorIndexType = 'diskANN' | 'quantizedFlat' | 'flat';

export interface ChunkContainerOptions {
  id: string;
  dimensions: number;
  /** 既定 diskANN（件数が多くても速い）。quantizedFlat は数万件まで、flat は 505 次元までで正確。 */
  indexType?: CosmosVectorIndexType;
  /** 既定 /embedding。 */
  embeddingPath?: string;
}

const INDEX_TYPES: Record<CosmosVectorIndexType, VectorIndexType> = {
  diskANN: VectorIndexType.DiskANN,
  quantizedFlat: VectorIndexType.QuantizedFlat,
  flat: VectorIndexType.Flat,
};

/** チャンク用コンテナーの定義を作る。 */
export function buildChunkContainerDefinition(o: ChunkContainerOptions): ContainerDefinition {
  const indexType = o.indexType ?? 'diskANN';
  const path = o.embeddingPath ?? '/embedding';
  const max = indexType === 'flat' ? 505 : 4096;
  if (!Number.isInteger(o.dimensions) || o.dimensions < 1 || o.dimensions > max) throw new RangeError(`dimensions は 1〜${max} の整数（${indexType}）`);
  if (!/^\/[A-Za-z_][A-Za-z0-9_]*$/.test(path)) throw new RangeError(`embeddingPath の形式が不正です: ${path}`);
  if (!o.id) throw new RangeError('コンテナー id が空です');
  return {
    id: o.id,
    partitionKey: { paths: ['/tenantId'] },
    vectorEmbeddingPolicy: {
      vectorEmbeddings: [{ path, dataType: VectorEmbeddingDataType.Float32, dimensions: o.dimensions, distanceFunction: VectorEmbeddingDistanceFunction.Cosine }],
    },
    indexingPolicy: {
      indexingMode: 'consistent',
      automatic: true,
      includedPaths: [{ path: '/*' }],
      excludedPaths: [{ path: `${path}/*` }, { path: '/content/?' }, { path: '/"_etag"/?' }],
      vectorIndexes: [{ path, type: INDEX_TYPES[indexType] }],
    },
  };
}

/** コンテナーがなければ作る（あれば既存のものを返す。既存の方針は変わらない）。 */
export async function ensureChunkContainer(database: Pick<Database, 'containers'>, o: ChunkContainerOptions): Promise<Container> {
  const { container } = await database.containers.createIfNotExists(buildChunkContainerDefinition(o));
  return container;
}

function validateChunk(c: CosmosChunk, dimensions: number) {
  if (!c.tenantId || !c.docId) throw new RangeError(`tenantId / docId が空です: ${c.id}`);
  if (!c.id || /[/\\?#]/.test(c.id) || c.id.length > 255) throw new RangeError(`id に使えない文字があります: ${c.id}`);
  if (c.embedding.length !== dimensions) throw new RangeError(`次元数が違います: ${c.id}（${c.embedding.length} ≠ ${dimensions}）`);
  if (!c.embedding.every(Number.isFinite)) throw new RangeError(`埋め込みに数値でない値があります: ${c.id}`);
}

/** チャンクの id（文書と番号から決まる。パーティションがテナントなので tenantId は含めない）。 */
export function cosmosChunkId(docId: string, chunkIndex: number): string {
  return `${encodeURIComponent(docId)}:${chunkIndex}`;
}

/** まとめて upsert する（concurrency 件ずつ並列。429 は SDK が待って再試行する）。合計 RU を返す。 */
export async function upsertChunks(
  container: Pick<Container, 'items'>,
  chunks: CosmosChunk[],
  o: { dimensions: number; concurrency?: number; abortSignal?: AbortSignal },
): Promise<{ upserted: number; requestCharge: number }> {
  const concurrency = o.concurrency ?? 8;
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 64) throw new RangeError('concurrency は 1〜64 の整数');
  for (const c of chunks) validateChunk(c, o.dimensions);
  let next = 0;
  let requestCharge = 0;
  const now = new Date().toISOString();
  const worker = async () => {
    while (next < chunks.length) {
      o.abortSignal?.throwIfAborted();
      const c = chunks[next++]!;
      const r = await container.items.upsert({ ...c, updatedAt: c.updatedAt ?? now }, { abortSignal: o.abortSignal });
      requestCharge += r.requestCharge ?? 0;
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, worker));
  return { upserted: chunks.length, requestCharge };
}

export interface CosmosVectorQuery {
  tenantId: string;
  embedding: number[];
  /** 既定 5・最大 100。 */
  topK?: number;
  /** これ以下の類似度は返さない（cosine、例 0.3）。 */
  minScore?: number;
  docId?: string;
  /** 既定 /embedding（コンテナー定義と同じにする）。 */
  embeddingPath?: string;
}

const PROJECTION = 'c.id, c.docId, c.chunkIndex, c.title, c.content, c.url, c.headings';

/** パラメーター化した VectorDistance のクエリを作る。 */
export function buildVectorQuery(q: CosmosVectorQuery): SqlQuerySpec {
  const topK = q.topK ?? 5;
  if (!Number.isInteger(topK) || topK < 1 || topK > 100) throw new RangeError('topK は 1〜100 の整数');
  if (!q.tenantId) throw new RangeError('tenantId が空です');
  if (!q.embedding.length || !q.embedding.every(Number.isFinite)) throw new RangeError('embedding が不正です');
  const path = q.embeddingPath ?? '/embedding';
  if (!/^\/[A-Za-z_][A-Za-z0-9_]*$/.test(path)) throw new RangeError(`embeddingPath の形式が不正です: ${path}`);
  const field = `c.${path.slice(1)}`;
  const distance = `VectorDistance(${field}, @embedding)`;
  const where = ['c.tenantId = @tenantId'];
  const parameters: SqlQuerySpec['parameters'] = [
    { name: '@embedding', value: q.embedding },
    { name: '@tenantId', value: q.tenantId },
  ];
  if (q.docId) {
    where.push('c.docId = @docId');
    parameters.push({ name: '@docId', value: q.docId });
  }
  if (q.minScore !== undefined) {
    if (!(q.minScore >= -1 && q.minScore <= 1)) throw new RangeError('minScore は -1〜1');
    where.push(`${distance} > @minScore`);
    parameters.push({ name: '@minScore', value: q.minScore });
  }
  return {
    query: `SELECT TOP ${topK} ${PROJECTION}, ${distance} AS score FROM c WHERE ${where.join(' AND ')} ORDER BY ${distance}`,
    parameters,
  };
}

export type CosmosHit = Omit<CosmosChunk, 'tenantId' | 'embedding' | 'updatedAt'> & { score: number };

/** テナントのパーティション内だけで近傍検索する。消費した RU も返す。 */
export async function searchChunks(
  container: Pick<Container, 'items'>,
  q: CosmosVectorQuery,
  o: { abortSignal?: AbortSignal } = {},
): Promise<{ hits: CosmosHit[]; requestCharge: number }> {
  const spec = buildVectorQuery(q);
  const r = await container.items.query<CosmosHit>(spec, { partitionKey: q.tenantId, abortSignal: o.abortSignal }).fetchAll();
  return { hits: r.resources, requestCharge: r.requestCharge ?? 0 };
}

/** 文書のチャンクをすべて消す（再取り込みの前や文書の削除時）。消した件数を返す。 */
export async function deleteDocumentChunks(container: Pick<Container, 'items' | 'item'>, tenantId: string, docId: string): Promise<number> {
  if (!tenantId || !docId) throw new RangeError('tenantId / docId が空です');
  const { resources } = await container.items
    .query<{ id: string }>({ query: 'SELECT c.id FROM c WHERE c.tenantId = @tenantId AND c.docId = @docId', parameters: [{ name: '@tenantId', value: tenantId }, { name: '@docId', value: docId }] }, { partitionKey: tenantId })
    .fetchAll();
  for (const { id } of resources) await container.item(id, tenantId).delete();
  return resources.length;
}
