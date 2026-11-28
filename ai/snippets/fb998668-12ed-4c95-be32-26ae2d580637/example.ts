/**
 * 使用例: 環境変数でプロバイダーを切り替える（lib/ai/chatModel.ts に置き、サーバー側だけで import する）。
 *
 * .env.local（Anthropic・既定）
 *   AI_PROVIDER=anthropic
 *   ANTHROPIC_API_KEY=...            # シークレットストアから注入する
 *   ANTHROPIC_MODEL=claude-sonnet-5-5 # 任意。上書きしたいときだけ
 *
 * .env.local（Azure OpenAI・キーなし）
 *   AI_PROVIDER=azure
 *   AZURE_OPENAI_RESOURCE_NAME=my-aoai   # https://my-aoai.openai.azure.com のリソース名
 *   AZURE_OPENAI_DEPLOYMENT=gpt-chat     # ポータルで付けたデプロイ名
 *   # AZURE_OPENAI_API_KEY=...           # 付けるとキー認証。付けなければ DefaultAzureCredential（az login / マネージド ID）
 */
import { generateText } from 'ai';
import { ChatModelConfigError, getChatModel } from './chatModel';

export async function healthCheck(): Promise<{ ok: boolean; provider?: string; modelId?: string; reason?: string }> {
  try {
    const { model, provider, modelId } = getChatModel();
    // 起動確認は最小のトークンで（費用がかかる。頻繁に呼ばない）
    await generateText({ model, prompt: 'ping', maxOutputTokens: 5, maxRetries: 0 });
    return { ok: true, provider, modelId };
  } catch (e) {
    if (e instanceof ChatModelConfigError) return { ok: false, reason: e.issues.join(' / ') };
    return { ok: false, reason: 'モデルへの接続に失敗しました' };
  }
}
