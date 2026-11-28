/**
 * 使用例: Azure AI Search にチャンク用のインデックスを作り、取り込んでハイブリッド検索する。
 * 環境変数: AZURE_SEARCH_ENDPOINT（https://<service>.search.windows.net）。キー認証にするなら AZURE_SEARCH_API_KEY（サーバーだけに置く）。
 * キーがなければ DefaultAzureCredential（ローカルは az login、Azure 上はマネージド ID）で認証する。
 */
import { embed, type EmbeddingModel } from 'ai';
import { chunkDocument, embedChunks } from './embeddings';
import {
  chunkKey, createChunkIndexClient, createChunkSearchClient, deleteDocumentChunks, ensureChunkIndex, escapeODataString, hybridSearch, upsertSearchChunks,
} from './azureAiSearchStore';

const endpoint = process.env.AZURE_SEARCH_ENDPOINT!;
const indexName = 'rag-chunks';
const DIMENSIONS = 1536;
const client = createChunkSearchClient({ endpoint, indexName });

/** デプロイ時に流す（同じ名前なら定義を更新する。次元数などベクトル フィールドの変更は作り直しが要る）。 */
export async function setup() {
  await ensureChunkIndex(createChunkIndexClient({ endpoint }), { name: indexName, dimensions: DIMENSIONS, semanticConfigurationName: 'default' });
}

/** 1 文書を取り込み直す。 */
export async function ingestDocument(embeddingModel: EmbeddingModel, tenantId: string, doc: { id: string; title: string; text: string; url?: string }) {
  const chunks = await embedChunks(embeddingModel, chunkDocument(doc), { dimensions: DIMENSIONS });
  await deleteDocumentChunks(client, tenantId, doc.id);
  await upsertSearchChunks(
    client,
    chunks.map((c) => ({ id: chunkKey(tenantId, doc.id, c.index), tenantId, docId: doc.id, chunkIndex: c.index, title: doc.title, content: c.text, url: doc.url ?? null, headings: c.headings, updatedAt: new Date(), embedding: c.embedding })),
    { dimensions: DIMENSIONS },
  );
}

/** 質問でハイブリッド検索する（tenantId はセッションから。docId で絞る例つき）。 */
export async function searchForQuestion(embeddingModel: EmbeddingModel, tenantId: string, question: string, docId?: string) {
  const { embedding } = await embed({ model: embeddingModel, value: question });
  return hybridSearch(client, {
    tenantId,
    text: question,
    embedding,
    topK: 8,
    filter: docId ? `docId eq '${escapeODataString(docId)}'` : undefined,
    semanticConfigurationName: 'default',
  });
}
