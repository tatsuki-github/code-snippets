/**
 * Postgres + pgvector を RAG のベクトルストアにする（Drizzle ORM 0.45：drizzle-orm/pg-core の vector 列と HNSW インデックス）。
 * - rag_chunks テーブル: tenant_id・doc_id・chunk_index・title・content・url・metadata・embedding vector(N)。
 *   HNSW（vector_cosine_ops）・(tenant_id, doc_id) の索引・(tenant_id, doc_id, chunk_index) の一意制約。
 * - 投入: INSERT ... ON CONFLICT (id) DO UPDATE（upsert）を batchSize 件ずつ。再取り込みで減ったチャンクは deleteStaleChunks で消す。
 * - 検索: cosineDistance（<=>）の昇順で近傍を取り、tenant_id で必ず絞る。類似度は 1 - 距離。
 *   tenant で絞ると HNSW の候補（ef_search、既定 40）から外れて件数が足りなくなることがある。pgvector 0.8 以上なら
 *   hnsw: { iterativeScan: true } で SET LOCAL hnsw.iterative_scan = relaxed_order を使う（トランザクション内で実行する）。
 * マイグレーション: pgvectorStore.sql（CREATE EXTENSION vector など）を drizzle-kit の生成より先に流す。
 * 次元数（EMBEDDING_DIMENSIONS）は埋め込みモデルに合わせる（text-embedding-3-small は 1536）。後から変えるには列の作り直しが要る。
 * HNSW の索引は 2,000 次元まで（それを超えるなら halfvec 列か次元の縮小を使う）。
 */
import { and, asc, cosineDistance, eq, gte, sql, type SQL } from 'drizzle-orm';
import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, vector, type PgDatabase, type PgQueryResultHKT } from 'drizzle-orm/pg-core';

export const EMBEDDING_DIMENSIONS = 1536;

export const ragChunks = pgTable(
  'rag_chunks',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    docId: text('doc_id').notNull(),
    chunkIndex: integer('chunk_index').notNull(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    url: text('url'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    embedding: vector('embedding', { dimensions: EMBEDDING_DIMENSIONS }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('rag_chunks_embedding_hnsw').using('hnsw', t.embedding.op('vector_cosine_ops')).with({ m: 16, ef_construction: 64 }),
    index('rag_chunks_tenant_doc').on(t.tenantId, t.docId),
    uniqueIndex('rag_chunks_tenant_doc_chunk').on(t.tenantId, t.docId, t.chunkIndex),
  ],
);
export type RagChunkRow = typeof ragChunks.$inferSelect;
export type NewRagChunk = typeof ragChunks.$inferInsert;

/** node-postgres / postgres.js / Neon などどのドライバーの drizzle でも受ける。 */
export type AnyPgDb = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/** 1 チャンクの id（テナント・文書・番号から決まる。再取り込みで同じ行を上書きする）。 */
export function ragChunkId(tenantId: string, docId: string, chunkIndex: number): string {
  return `${tenantId}:${docId}:${chunkIndex}`;
}

function validate(rows: NewRagChunk[], dimensions: number) {
  for (const r of rows) {
    if (!r.tenantId || !r.docId) throw new RangeError(`tenantId / docId が空です: ${r.id}`);
    if (r.embedding.length !== dimensions) throw new RangeError(`次元数が違います: ${r.id}（${r.embedding.length} ≠ ${dimensions}）`);
    if (!r.embedding.every(Number.isFinite)) throw new RangeError(`埋め込みに数値でない値があります: ${r.id}`);
  }
}

/** upsert の文を組み立てる（.toSQL() で確認できる）。 */
export function buildUpsertChunks(db: AnyPgDb, rows: NewRagChunk[]) {
  return db
    .insert(ragChunks)
    .values(rows)
    .onConflictDoUpdate({
      target: ragChunks.id,
      set: {
        title: sql`excluded.title`,
        content: sql`excluded.content`,
        url: sql`excluded.url`,
        metadata: sql`excluded.metadata`,
        embedding: sql`excluded.embedding`,
        updatedAt: sql`now()`,
      },
    });
}

/** まとめて upsert する（1 文あたり batchSize 件。Postgres のパラメーター上限 65,535 を超えないように）。 */
export async function upsertChunks(db: AnyPgDb, rows: NewRagChunk[], o: { batchSize?: number; dimensions?: number } = {}): Promise<number> {
  const batchSize = o.batchSize ?? 200;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize * 11 > 65_535) throw new RangeError('batchSize は 1〜5,957 の整数');
  validate(rows, o.dimensions ?? EMBEDDING_DIMENSIONS);
  if (!rows.length) return 0;
  await db.transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += batchSize) await buildUpsertChunks(tx, rows.slice(i, i + batchSize));
  });
  return rows.length;
}

/** 再取り込みで減ったチャンク（chunk_index >= keepCount）を消す文。 */
export function buildDeleteStaleChunks(db: AnyPgDb, tenantId: string, docId: string, keepCount: number) {
  return db.delete(ragChunks).where(and(eq(ragChunks.tenantId, tenantId), eq(ragChunks.docId, docId), gte(ragChunks.chunkIndex, keepCount)));
}
export async function deleteStaleChunks(db: AnyPgDb, tenantId: string, docId: string, keepCount: number): Promise<void> {
  if (!Number.isInteger(keepCount) || keepCount < 0) throw new RangeError('keepCount は 0 以上の整数');
  await buildDeleteStaleChunks(db, tenantId, docId, keepCount);
}

export interface VectorQuery {
  tenantId: string;
  embedding: number[];
  /** 返す件数（既定 5・最大 100）。 */
  topK?: number;
  /** これ未満の類似度（1 - コサイン距離）は返さない（例 0.3）。 */
  minSimilarity?: number;
  /** 文書で絞る（任意）。 */
  docId?: string;
}

/** 近傍検索の SELECT 文（.toSQL() で確認できる）。ORDER BY は距離そのもの（式を変えると HNSW の索引が使われない）。 */
export function buildSearchChunks(db: AnyPgDb, q: VectorQuery) {
  const topK = q.topK ?? 5;
  if (!Number.isInteger(topK) || topK < 1 || topK > 100) throw new RangeError('topK は 1〜100 の整数');
  if (!q.tenantId) throw new RangeError('tenantId が空です');
  if (!q.embedding.length || !q.embedding.every(Number.isFinite)) throw new RangeError('embedding が不正です');
  const distance = cosineDistance(ragChunks.embedding, q.embedding);
  const conds: SQL[] = [eq(ragChunks.tenantId, q.tenantId)];
  if (q.docId) conds.push(eq(ragChunks.docId, q.docId));
  if (q.minSimilarity !== undefined) {
    if (!(q.minSimilarity >= -1 && q.minSimilarity <= 1)) throw new RangeError('minSimilarity は -1〜1');
    // <=> は < より優先されるが、読みやすさのため括弧で囲む
    conds.push(sql`(${distance}) < ${1 - q.minSimilarity}`);
  }
  return db
    .select({
      id: ragChunks.id,
      docId: ragChunks.docId,
      chunkIndex: ragChunks.chunkIndex,
      title: ragChunks.title,
      content: ragChunks.content,
      url: ragChunks.url,
      score: sql<number>`1 - (${distance})`.mapWith(Number),
    })
    .from(ragChunks)
    .where(and(...conds))
    .orderBy(asc(distance))
    .limit(topK);
}

export interface SearchSettings {
  /** HNSW の探索幅（既定 40。大きいほど再現率が上がり遅くなる）。 */
  efSearch?: number;
  /** pgvector 0.8 以上: 絞り込みで件数が足りないとき索引を続けて読む。 */
  iterativeScan?: boolean;
}

/** 近傍検索を実行する。hnsw を指定するとトランザクション内で SET LOCAL してから検索する。 */
export async function searchChunks(db: AnyPgDb, q: VectorQuery, hnsw?: SearchSettings) {
  if (!hnsw) return buildSearchChunks(db, q);
  const ef = hnsw.efSearch;
  if (ef !== undefined && (!Number.isInteger(ef) || ef < 1 || ef > 1000)) throw new RangeError('efSearch は 1〜1000 の整数');
  return db.transaction(async (tx) => {
    // SET は値をパラメーターにできないので、検証済みの整数だけを埋め込む
    if (ef !== undefined) await tx.execute(sql.raw(`SET LOCAL hnsw.ef_search = ${ef}`));
    if (hnsw.iterativeScan) await tx.execute(sql.raw('SET LOCAL hnsw.iterative_scan = relaxed_order'));
    const rows = await buildSearchChunks(tx, q);
    // relaxed_order は順序が前後しうるので並べ直す
    return hnsw.iterativeScan ? rows.sort((a, b) => b.score - a.score) : rows;
  });
}
