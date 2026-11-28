/**
 * 使用例: Markdown の文書を見出し付きで分割し、Azure OpenAI の埋め込みモデルでまとめてベクトルにする。
 * 環境変数: AZURE_OPENAI_RESOURCE_NAME・AZURE_OPENAI_EMBEDDING_DEPLOYMENT（text-embedding-3-small のデプロイ名など）。
 * キーは使わず Entra ID（DefaultAzureCredential）のトークンで呼ぶ。
 */
import { createAzure } from '@ai-sdk/azure';
import { DefaultAzureCredential, getBearerTokenProvider } from '@azure/identity';
import { chunkDocument, embedChunks } from './embeddings';

const azure = createAzure({
  resourceName: process.env.AZURE_OPENAI_RESOURCE_NAME,
  tokenProvider: getBearerTokenProvider(new DefaultAzureCredential(), 'https://cognitiveservices.azure.com/.default'),
});
const embeddingModel = azure.embedding(process.env.AZURE_OPENAI_EMBEDDING_DEPLOYMENT ?? 'text-embedding-3-small');

export async function embedMarkdown(doc: { id: string; title: string; text: string }, signal?: AbortSignal) {
  const chunks = chunkDocument(doc, { maxChars: 800, overlap: 120 });
  const embedded = await embedChunks(embeddingModel, chunks, {
    dimensions: 1536,
    batchSize: 64,
    abortSignal: signal,
    onProgress: (done, total) => console.info(`埋め込み ${done}/${total}`),
  });
  // embedded[i] = { id: 'doc#0', text, headings: ['就業規則', '休暇'], embedding: number[1536], ... }
  return embedded;
}
