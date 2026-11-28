import type { TokenCredential } from '@azure/identity';
import { generateText } from 'ai';
import { describe, expect, it } from 'vitest';
import { ChatModelConfigError, DEFAULT_ANTHROPIC_MODEL, createChatModel, loadChatModelConfig } from './chatModel';

/** 要求を記録して失敗させる偽の fetch（実際の API には接続しない）。 */
function recordingFetch() {
  const requests: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? '{}')) });
    return new Response(JSON.stringify({ error: { message: 'stop here' } }), { status: 400, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { f, requests };
}
const credential = (): TokenCredential & { scopes: string[] } => {
  const scopes: string[] = [];
  return { scopes, getToken: async (s) => { scopes.push(...(Array.isArray(s) ? s : [s])); return { token: 'entra-token', expiresOnTimestamp: Date.now() + 3600_000 }; } };
};

describe('loadChatModelConfig', () => {
  it('既定は Anthropic で、モデル ID を環境変数で上書きできる', () => {
    expect(loadChatModelConfig({ ANTHROPIC_API_KEY: 'k' })).toEqual({ provider: 'anthropic', apiKey: 'k', modelId: DEFAULT_ANTHROPIC_MODEL, baseURL: undefined });
    expect(loadChatModelConfig({ AI_PROVIDER: 'Anthropic', ANTHROPIC_API_KEY: 'k', ANTHROPIC_MODEL: 'claude-opus-5-5' })).toMatchObject({ modelId: 'claude-opus-5-5' });
    expect(loadChatModelConfig({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_MODEL: '' })).toMatchObject({ modelId: DEFAULT_ANTHROPIC_MODEL });
  });

  it('Azure はリソース名とデプロイ名が必須、キーは任意', () => {
    expect(loadChatModelConfig({ AI_PROVIDER: 'azure', AZURE_OPENAI_RESOURCE_NAME: 'my-aoai', AZURE_OPENAI_DEPLOYMENT: 'chat' })).toEqual({
      provider: 'azure', resourceName: 'my-aoai', deployment: 'chat', apiKey: undefined, apiVersion: undefined,
    });
  });

  it('不足・誤りは変数名だけを並べたエラーにする（値は出さない）', () => {
    const err = (env: Record<string, string>) => { try { loadChatModelConfig(env); } catch (e) { return e as ChatModelConfigError; } throw new Error('例外にならなかった'); };
    expect(err({}).issues).toEqual(['ANTHROPIC_API_KEY を設定してください']);
    const az = err({ AI_PROVIDER: 'azure', AZURE_OPENAI_RESOURCE_NAME: 'https://x.openai.azure.com', AZURE_OPENAI_API_KEY: 'secret-key' });
    expect(az).toBeInstanceOf(ChatModelConfigError);
    expect(az.issues.join()).toContain('AZURE_OPENAI_DEPLOYMENT');
    expect(az.issues.join()).toContain('リソース名');
    expect(az.message).not.toContain('secret-key');
    expect(err({ AI_PROVIDER: 'openai' }).message).toContain('anthropic か azure');
  });
});

describe('createChatModel', () => {
  it('Anthropic: x-api-key で Messages API にモデル ID を送る', async () => {
    const { f, requests } = recordingFetch();
    const m = createChatModel({ provider: 'anthropic', apiKey: 'test-key', modelId: 'claude-sonnet-5-5' }, { fetch: f });
    expect(m).toMatchObject({ provider: 'anthropic', modelId: 'claude-sonnet-5-5' });
    await expect(generateText({ model: m.model, prompt: 'hi', maxRetries: 0 })).rejects.toThrow();
    expect(requests[0]!.url).toBe('https://api.anthropic.com/v1/messages');
    expect(requests[0]!.headers.get('x-api-key')).toBe('test-key');
    expect(requests[0]!.body.model).toBe('claude-sonnet-5-5');
  });

  it('Azure: キーなしなら Entra のトークン（Cognitive Services のスコープ）で、リソースの v1 エンドポイントに送る', async () => {
    const { f, requests } = recordingFetch();
    const cred = credential();
    const m = createChatModel({ provider: 'azure', resourceName: 'my-aoai', deployment: 'gpt-chat' }, { fetch: f, credential: cred });
    expect(m).toMatchObject({ provider: 'azure', modelId: 'gpt-chat' });
    await expect(generateText({ model: m.model, prompt: 'hi', maxRetries: 0 })).rejects.toThrow();
    expect(requests[0]!.url).toMatch(/^https:\/\/my-aoai\.openai\.azure\.com\/openai\/v1\//);
    expect(requests[0]!.headers.get('authorization')).toBe('Bearer entra-token');
    expect(requests[0]!.headers.get('api-key')).toBeNull();
    expect(requests[0]!.body.model).toBe('gpt-chat');
    expect(cred.scopes).toContain('https://cognitiveservices.azure.com/.default');
  });

  it('Azure: キーがあれば api-key ヘッダーで送る', async () => {
    const { f, requests } = recordingFetch();
    const m = createChatModel({ provider: 'azure', resourceName: 'my-aoai', deployment: 'gpt-chat', apiKey: 'azure-key' }, { fetch: f });
    await expect(generateText({ model: m.model, prompt: 'hi', maxRetries: 0 })).rejects.toThrow();
    expect(requests[0]!.headers.get('api-key')).toBe('azure-key');
    expect(requests[0]!.headers.get('authorization')).toBeNull();
  });
});
