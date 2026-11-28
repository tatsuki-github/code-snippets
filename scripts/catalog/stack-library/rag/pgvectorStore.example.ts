/**
 * 使用例: 文書を分割・埋め込みして Postgres（pgvector）に入れ、テナントで絞って近傍検索する。
 * 事前に pgvectorStore.sql を流す（Azure Database for PostgreSQL フレキシブル サーバーは azure.extensions に VECTOR を許可しておく）。
 * 接続文字列は環境変数 DATABASE_URL から受け取る。ドライバー（pg）は案件側で入れる。
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { embed, type EmbeddingModel } from 'ai';
import { chunkDocument, embedChunks } from './embeddings';
import { deleteStaleChunks, ragChunkId, searchChunks, upsertChunks } from './pgvectorStore';

const db = drizzle(process.env.DATABASE_URL!);

/** 1 文書を取り込み直す（同じ id の行は上書きし、減ったチャンクは消す）。 */
export async function ingestDocument(embeddingModel: EmbeddingModel, tenantId: string, doc: { id: string; title: string; text: string; url?: string }) {
  const chunks = await embedChunks(embeddingModel, chunkDocument(doc), { dimensions: 1536 });
  await upsertChunks(
    db,
    chunks.map((c) => ({
      id: ragChunkId(tenantId, doc.id, c.index),
      tenantId,
      docId: doc.id,
      chunkIndex: c.index,
      title: doc.title,
      content: c.text,
      url: doc.url ?? null,
      metadata: { headings: c.headings },
      embedding: c.embedding,
    })),
  );
  await deleteStaleChunks(db, tenantId, doc.id, chunks.length);
  return chunks.length;
}

/** 質問に近いチャンクを返す（tenantId はセッションから。リクエストの値を使わない）。 */
export async function searchForQuestion(embeddingModel: EmbeddingModel, tenantId: string, question: string) {
  const { embedding } = await embed({ model: embeddingModel, value: question });
  return searchChunks(db, { tenantId, embedding, topK: 8, minSimilarity: 0.3 }, { efSearch: 100, iterativeScan: true });
}
