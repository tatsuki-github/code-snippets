/**
 * 使用例: app/api/rag/route.ts（Next.js App Router）。社内文書に基づいて出典付きで答える。
 * ストアは Azure AI Search（azureAiSearchStore）を RetrievalStore に包んで渡す。pgvector / Cosmos DB でも search の中身を替えるだけ。
 * 画面は useChat で受け、message.metadata.sources を回答の下に「[1] タイトル」のリンクとして並べる。
 * 環境変数: AZURE_OPENAI_RESOURCE_NAME・AZURE_OPENAI_DEPLOYMENT・AZURE_OPENAI_EMBEDDING_DEPLOYMENT・AZURE_SEARCH_ENDPOINT。
 */
import { createAzure } from '@ai-sdk/azure';
import { DefaultAzureCredential, getBearerTokenProvider } from '@azure/identity';
import { convertToModelMessages, type UIMessage } from 'ai';
import { createChunkSearchClient, hybridSearch } from './azureAiSearchStore';
import { ragAnswer, ragUIMessageResponse, type RetrievalStore } from './ragAnswer';

export const maxDuration = 60;

const azure = createAzure({
  resourceName: process.env.AZURE_OPENAI_RESOURCE_NAME,
  tokenProvider: getBearerTokenProvider(new DefaultAzureCredential(), 'https://cognitiveservices.azure.com/.default'),
});
const searchClient = createChunkSearchClient({ endpoint: process.env.AZURE_SEARCH_ENDPOINT!, indexName: 'rag-chunks' });

const store: RetrievalStore = {
  search: async ({ tenantId, text, embedding, topK }, abortSignal) =>
    (await hybridSearch(searchClient, { tenantId, text, embedding, topK, abortSignal })).map((h) => ({ ...h, score: h.rerankerScore ?? h.score })),
};

/** 案件の認証に置き換える（tenantId はセッションから。リクエストの本文を信用しない）。 */
async function getSession(_req: Request): Promise<{ tenantId: string } | null> {
  return null;
}

export async function POST(req: Request) {
  const session = await getSession(req);
  if (!session) return Response.json({ error: { code: 'unauthorized', message: 'サインインしてください。' } }, { status: 401 });

  const { messages } = (await req.json()) as { messages: UIMessage[] };
  const last = messages.at(-1);
  const question = last?.role === 'user' ? last.parts.map((p) => (p.type === 'text' ? p.text : '')).join('') : '';
  if (!question.trim()) return Response.json({ error: { code: 'invalid_request', message: '質問を入力してください。' } }, { status: 400 });

  const answer = await ragAnswer({
    model: azure(process.env.AZURE_OPENAI_DEPLOYMENT!),
    embeddingModel: azure.embedding(process.env.AZURE_OPENAI_EMBEDDING_DEPLOYMENT!),
    store,
    tenantId: session.tenantId,
    question,
    history: await convertToModelMessages(messages.slice(-7, -1)),
    topK: 6,
    abortSignal: req.signal,
  });
  // 引用のない回答や存在しない番号を記録しておくと、プロンプトや検索の改善に使える
  void answer.citations.then((c) => c.unknown.length && console.warn('存在しない出典番号', c.unknown)).catch(() => {});
  return ragUIMessageResponse(answer, { originalMessages: messages });
}
