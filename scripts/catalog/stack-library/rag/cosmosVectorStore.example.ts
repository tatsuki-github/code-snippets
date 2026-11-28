/**
 * 使用例: Cosmos DB for NoSQL にチャンクを入れ、テナント内で近傍検索する。
 * 接続はエンドポイント（環境変数 COSMOS_ENDPOINT）と Entra ID（DefaultAzureCredential）で行う。キーは使わない。
 * 実行するアプリの ID に「Cosmos DB Built-in Data Contributor」のデータ プレーン ロールを付けておく。
 * Entra ID ではコンテナーの作成（管理プレーン）ができないので、ensureChunkContainer はデプロイ時に管理者の権限で 1 回だけ流すか、Bicep などで同じ定義を作る。
 */
import { CosmosClient } from '@azure/cosmos';
import { DefaultAzureCredential } from '@azure/identity';
import { embed, type EmbeddingModel } from 'ai';
import { chunkDocument, embedChunks } from './embeddings';
import { cosmosChunkId, deleteDocumentChunks, ensureChunkContainer, searchChunks, upsertChunks } from './cosmosVectorStore';

const client = new CosmosClient({ endpoint: process.env.COSMOS_ENDPOINT!, aadCredentials: new DefaultAzureCredential() });
const database = client.database(process.env.COSMOS_DATABASE ?? 'rag');
const container = database.container('rag-chunks');

/** デプロイ時に 1 回だけ（定義は buildChunkContainerDefinition と同じ）。 */
export async function setup() {
  await ensureChunkContainer(database, { id: 'rag-chunks', dimensions: 1536, indexType: 'diskANN' });
}

/** 1 文書を取り込み直す（古いチャンクを消してから入れる）。 */
export async function ingestDocument(embeddingModel: EmbeddingModel, tenantId: string, doc: { id: string; title: string; text: string; url?: string }) {
  const chunks = await embedChunks(embeddingModel, chunkDocument(doc), { dimensions: 1536 });
  await deleteDocumentChunks(container, tenantId, doc.id);
  const r = await upsertChunks(
    container,
    chunks.map((c) => ({ id: cosmosChunkId(doc.id, c.index), tenantId, docId: doc.id, chunkIndex: c.index, title: doc.title, content: c.text, url: doc.url, headings: c.headings, embedding: c.embedding })),
    { dimensions: 1536, concurrency: 8 },
  );
  console.info(`取り込み: ${r.upserted} 件 / ${r.requestCharge.toFixed(1)} RU`);
}

/** 質問に近いチャンク（tenantId はセッションから受け取る）。 */
export async function searchForQuestion(embeddingModel: EmbeddingModel, tenantId: string, question: string) {
  const { embedding } = await embed({ model: embeddingModel, value: question });
  const { hits } = await searchChunks(container, { tenantId, embedding, topK: 8, minScore: 0.3 });
  return hits;
}
