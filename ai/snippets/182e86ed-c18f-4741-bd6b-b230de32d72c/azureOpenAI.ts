/**
 * Azure OpenAI（Azure AI Foundry のモデル デプロイ）を openai パッケージの AzureOpenAI + Microsoft Entra ID で呼ぶ（API キーなし）。
 * - 認証: getBearerTokenProvider(credential, 'https://cognitiveservices.azure.com/.default')。要求ごとに有効なトークンを返す（期限前の更新は identity が行う）。
 * - チャット補完（1 回で返す）と、ストリーミングで文字（差分）を順に返す非同期ジェネレーター。
 * - 429 / 5xx / 接続エラーの再試行は SDK の maxRetries（retry-after を尊重）に任せる。ここで重ねて再試行しない。
 * 必要なロール: Cognitive Services OpenAI User（推論のみ）。
 */
import { AzureOpenAI } from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { getBearerTokenProvider, type TokenCredential } from '@azure/identity';

export const COGNITIVE_SERVICES_SCOPE = 'https://cognitiveservices.azure.com/.default';

export interface AzureOpenAIConfig {
  /** https://<resource>.openai.azure.com または https://<resource>.cognitiveservices.azure.com */
  endpoint: string;
  /** デプロイ名（モデル名ではない。ポータルでデプロイ時に付けた名前）。 */
  deployment: string;
  /** API のバージョン（例: '2024-10-21'）。使う機能が入っている GA 版を指定する。 */
  apiVersion: string;
  credential: TokenCredential;
  /** 既定 3。指数バックオフ + retry-after。長い同期処理なら増やす、ユーザー待ちの画面なら減らす。 */
  maxRetries?: number;
  /** 1 要求のタイムアウト（ミリ秒、既定 60 秒）。SDK の既定（10 分）は Web の要求には長すぎる。 */
  timeoutMs?: number;
  /** テスト用。 */
  fetch?: typeof fetch;
}

/** クライアントを作る。トークン プロバイダーと HTTP 接続を共有するため、アプリで 1 つを使い回す。 */
export function createAzureOpenAIClient(c: AzureOpenAIConfig): AzureOpenAI {
  if (!/^https:\/\/[a-z0-9-]+\.(openai\.azure\.com|cognitiveservices\.azure\.com|services\.ai\.azure\.com)\/?$/i.test(c.endpoint)) {
    throw new Error(`Azure OpenAI のエンドポイントの形式が不正です: ${c.endpoint}`);
  }
  if (!c.deployment) throw new Error('deployment（デプロイ名）を指定してください');
  return new AzureOpenAI({
    endpoint: c.endpoint,
    deployment: c.deployment,
    apiVersion: c.apiVersion,
    azureADTokenProvider: getBearerTokenProvider(c.credential, COGNITIVE_SERVICES_SCOPE),
    maxRetries: c.maxRetries ?? 3,
    timeout: c.timeoutMs ?? 60_000,
    fetch: c.fetch,
  });
}

export interface ChatOptions {
  /** 出力トークンの上限（推論モデルは max_completion_tokens。思考分も含む）。 */
  maxTokens?: number;
  temperature?: number;
  /** ユーザーが画面を離れたときなどに中断する。 */
  signal?: AbortSignal;
}

export interface ChatResult {
  text: string;
  finishReason: string | null;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
}

export class ContentFilteredError extends Error {
  constructor(readonly where: 'prompt' | 'completion') {
    super(where === 'prompt' ? '入力がコンテンツ フィルターでブロックされました' : '出力がコンテンツ フィルターで止められました');
    this.name = 'ContentFilteredError';
  }
}

/** チャット補完を 1 回呼んで本文を返す。 */
export async function chat(client: AzureOpenAI, messages: ChatCompletionMessageParam[], o: ChatOptions = {}): Promise<ChatResult> {
  let res;
  try {
    res = await client.chat.completions.create(
      // Azure では model はデプロイ名（クライアントの deployment が URL に入る）
      { model: client.deploymentName ?? '', messages, max_completion_tokens: o.maxTokens, temperature: o.temperature },
      { signal: o.signal },
    );
  } catch (e) {
    throw mapFilterError(e);
  }
  const choice = res.choices[0];
  if (choice?.finish_reason === 'content_filter') throw new ContentFilteredError('completion');
  return {
    text: choice?.message.content ?? '',
    finishReason: choice?.finish_reason ?? null,
    usage: res.usage ? { promptTokens: res.usage.prompt_tokens, completionTokens: res.usage.completion_tokens, totalTokens: res.usage.total_tokens } : undefined,
  };
}

/**
 * ストリーミングで差分の文字列を順に返す（SSE をそのまま画面へ流すとき用）。
 * Azure は最初にプロンプトのフィルター結果だけの chunk（choices が空）を送ることがあるので読み飛ばす。
 * ループを途中で抜ける（break / return）と、SDK が接続を閉じる。
 */
export async function* streamChatText(client: AzureOpenAI, messages: ChatCompletionMessageParam[], o: ChatOptions = {}): AsyncGenerator<string, ChatResult['usage'] | undefined> {
  let stream;
  try {
    stream = await client.chat.completions.create(
      { model: client.deploymentName ?? '', messages, max_completion_tokens: o.maxTokens, temperature: o.temperature, stream: true, stream_options: { include_usage: true } },
      { signal: o.signal },
    );
  } catch (e) {
    throw mapFilterError(e);
  }
  let usage: ChatResult['usage'];
  for await (const chunk of stream) {
    if (chunk.usage) usage = { promptTokens: chunk.usage.prompt_tokens, completionTokens: chunk.usage.completion_tokens, totalTokens: chunk.usage.total_tokens };
    const choice = chunk.choices[0];
    if (!choice) continue;
    if (choice.delta?.content) yield choice.delta.content;
    if (choice.finish_reason === 'content_filter') throw new ContentFilteredError('completion');
  }
  return usage;
}

/** 入力がフィルターに掛かると 400（code: content_filter）。ほかのエラーはそのまま（APIError の status で分岐できる）。 */
function mapFilterError(e: unknown): unknown {
  const err = e as { status?: number; code?: string | null };
  if (err?.status === 400 && err.code === 'content_filter') return new ContentFilteredError('prompt');
  return e;
}
