/**
 * AI チャットで使うモデルを環境変数から用意する（Vercel AI SDK 7）。Anthropic（Claude）と Azure OpenAI を切り替える。
 * - AI_PROVIDER=anthropic（既定）: ANTHROPIC_API_KEY が必須。ANTHROPIC_MODEL でモデル ID を上書き（既定 claude-sonnet-5-5）。
 * - AI_PROVIDER=azure: AZURE_OPENAI_RESOURCE_NAME（リソース名）と AZURE_OPENAI_DEPLOYMENT（デプロイ名）が必須。
 *   AZURE_OPENAI_API_KEY があればキーで、なければ Microsoft Entra ID（DefaultAzureCredential）で認証する（本番はキーなしを推奨）。
 *   Entra の場合、実行する ID に「Cognitive Services OpenAI User」が要る。
 * 注意: @ai-sdk/azure は apiKey を渡さないと AZURE_API_KEY を自動で読む。ここでは名前の衝突を避けるため明示して渡す。
 * 注意: @ai-sdk/azure 4 系の azure(deployment) は Responses API（/openai/v1/responses）を使う。古い api-version 固定の
 *       デプロイ URL が要る場合は AZURE_OPENAI_API_VERSION を設定する（useDeploymentBasedUrls も有効にする）。
 * サーバー専用（キーをクライアントへ出さない）。モデルは 1 回作って使い回す（getChatModel がキャッシュする）。
 */
import { createAnthropic } from '@ai-sdk/anthropic';
import { createAzure } from '@ai-sdk/azure';
import { DefaultAzureCredential, getBearerTokenProvider, type TokenCredential } from '@azure/identity';
import type { LanguageModel } from 'ai';
import { z } from 'zod';

export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-5';
export const COGNITIVE_SERVICES_SCOPE = 'https://cognitiveservices.azure.com/.default';

const nonEmpty = (name: string) => z.string({ error: `${name} を設定してください` }).trim().min(1, `${name} を設定してください`);
const optional = z.string().trim().min(1).optional().catch(undefined);

const anthropicEnv = z.object({
  AI_PROVIDER: z.literal('anthropic'),
  ANTHROPIC_API_KEY: nonEmpty('ANTHROPIC_API_KEY'),
  ANTHROPIC_MODEL: optional,
  ANTHROPIC_BASE_URL: z.url({ protocol: /^https$/ }).optional(),
});
const azureEnv = z.object({
  AI_PROVIDER: z.literal('azure'),
  AZURE_OPENAI_RESOURCE_NAME: nonEmpty('AZURE_OPENAI_RESOURCE_NAME').regex(/^[a-z0-9][a-z0-9-]{0,62}$/i, 'AZURE_OPENAI_RESOURCE_NAME はリソース名（英数字とハイフン）だけを書く（URL ではない）'),
  AZURE_OPENAI_DEPLOYMENT: nonEmpty('AZURE_OPENAI_DEPLOYMENT'),
  AZURE_OPENAI_API_KEY: optional,
  AZURE_OPENAI_API_VERSION: optional,
});
const envSchema = z.discriminatedUnion('AI_PROVIDER', [anthropicEnv, azureEnv]);

export type ChatModelConfig =
  | { provider: 'anthropic'; apiKey: string; modelId: string; baseURL?: string }
  | { provider: 'azure'; resourceName: string; deployment: string; apiKey?: string; apiVersion?: string };

export class ChatModelConfigError extends Error {
  constructor(readonly issues: string[]) {
    super(`AI モデルの設定が不正です: ${issues.join(' / ')}`);
    this.name = 'ChatModelConfigError';
  }
}

/** 環境変数を検証して設定にする。値（キー）はエラー文に含めない。 */
export function loadChatModelConfig(env: Record<string, string | undefined> = process.env): ChatModelConfig {
  const provider = (env.AI_PROVIDER ?? 'anthropic').trim().toLowerCase();
  const r = envSchema.safeParse({ ...env, AI_PROVIDER: provider });
  if (!r.success) {
    const issues = r.error.issues.map((i) => (i.path[0] === 'AI_PROVIDER' ? `AI_PROVIDER は anthropic か azure（指定: ${provider}）` : i.message));
    throw new ChatModelConfigError([...new Set(issues)]);
  }
  const e = r.data;
  return e.AI_PROVIDER === 'anthropic'
    ? { provider: 'anthropic', apiKey: e.ANTHROPIC_API_KEY, modelId: e.ANTHROPIC_MODEL ?? DEFAULT_ANTHROPIC_MODEL, baseURL: e.ANTHROPIC_BASE_URL }
    : { provider: 'azure', resourceName: e.AZURE_OPENAI_RESOURCE_NAME, deployment: e.AZURE_OPENAI_DEPLOYMENT, apiKey: e.AZURE_OPENAI_API_KEY, apiVersion: e.AZURE_OPENAI_API_VERSION };
}

export interface ChatModel {
  model: LanguageModel;
  provider: ChatModelConfig['provider'];
  /** ログ・保存用の識別子（Azure はデプロイ名）。 */
  modelId: string;
}

export interface CreateChatModelOptions {
  /** Azure をキーなしで使うときの資格情報（既定 DefaultAzureCredential）。テストやマネージド ID の指定に使う。 */
  credential?: TokenCredential;
  /** テスト用。 */
  fetch?: typeof fetch;
}

/** 設定からモデルを作る。 */
export function createChatModel(c: ChatModelConfig, o: CreateChatModelOptions = {}): ChatModel {
  if (c.provider === 'anthropic') {
    const anthropic = createAnthropic({ apiKey: c.apiKey, baseURL: c.baseURL, fetch: o.fetch });
    return { model: anthropic(c.modelId), provider: 'anthropic', modelId: c.modelId };
  }
  const azure = createAzure({
    resourceName: c.resourceName,
    ...(c.apiKey
      ? { apiKey: c.apiKey }
      : { tokenProvider: getBearerTokenProvider(o.credential ?? new DefaultAzureCredential(), COGNITIVE_SERVICES_SCOPE) }),
    ...(c.apiVersion ? { apiVersion: c.apiVersion, useDeploymentBasedUrls: true } : {}),
    fetch: o.fetch,
  });
  return { model: azure(c.deployment), provider: 'azure', modelId: c.deployment };
}

let cached: ChatModel | undefined;
/** process.env から作ったモデルを返す（初回だけ作る）。設定の誤りは最初の呼び出しで ChatModelConfigError になる。 */
export function getChatModel(): ChatModel {
  cached ??= createChatModel(loadChatModelConfig());
  return cached;
}
/** テスト用: キャッシュを捨てる。 */
export function resetChatModelCache(): void {
  cached = undefined;
}
