import type { TokenCredential } from '@azure/identity';
import { describe, expect, it } from 'vitest';
import { ContentFilteredError, chat, createAzureOpenAIClient, streamChatText } from './azureOpenAI';

const credential = (): TokenCredential & { scopes: string[] } => {
  const scopes: string[] = [];
  return { scopes, getToken: async (s) => { scopes.push(...(Array.isArray(s) ? s : [s])); return { token: 'entra-token', expiresOnTimestamp: Date.now() + 3600_000 }; } };
};

/** 要求を記録し、用意した応答を順に返す偽の fetch（本物の AzureOpenAI クライアントに渡す）。 */
function fakeFetch(responses: (() => Response)[]) {
  const requests: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? '{}')) });
    const next = responses.shift();
    if (!next) throw new Error('想定外の要求');
    return next();
  }) as typeof fetch;
  return { f, requests };
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const completion = (content: string, finish = 'stop') => ({
  id: 'c1', object: 'chat.completion', created: 0, model: 'gpt-4o',
  choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: finish }],
  usage: { prompt_tokens: 10, completion_tokens: 3, total_tokens: 13 },
});
const sse = (events: unknown[]) => () => new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
const config = (f: typeof fetch, cred = credential()) => ({ endpoint: 'https://my-aoai.openai.azure.com', deployment: 'chat-4o', apiVersion: '2024-10-21', credential: cred, fetch: f, maxRetries: 1 });

describe('chat', () => {
  it('Entra のトークンで、デプロイの URL と api-version に送る', async () => {
    const cred = credential();
    const { f, requests } = fakeFetch([json(completion('こんにちは'))]);
    const client = createAzureOpenAIClient(config(f, cred));
    const r = await chat(client, [{ role: 'user', content: 'hi' }], { maxTokens: 50 });
    expect(r).toEqual({ text: 'こんにちは', finishReason: 'stop', usage: { promptTokens: 10, completionTokens: 3, totalTokens: 13 } });
    const u = new URL(requests[0]!.url);
    expect(u.origin + u.pathname).toBe('https://my-aoai.openai.azure.com/openai/deployments/chat-4o/chat/completions');
    expect(u.searchParams.get('api-version')).toBe('2024-10-21');
    expect(requests[0]!.headers.get('authorization')).toBe('Bearer entra-token');
    expect(requests[0]!.headers.get('api-key')).toBeNull();
    expect(requests[0]!.body).toMatchObject({ messages: [{ role: 'user', content: 'hi' }], max_completion_tokens: 50 });
    expect(cred.scopes).toContain('https://cognitiveservices.azure.com/.default');
  });

  it('429 は SDK の maxRetries で再試行する（二重に再試行しない）', async () => {
    const { f, requests } = fakeFetch([json({ error: { message: 'Rate limit', code: '429' } }, 429, { 'retry-after-ms': '1' }), json(completion('ok'))]);
    expect((await chat(createAzureOpenAIClient(config(f)), [{ role: 'user', content: 'x' }])).text).toBe('ok');
    expect(requests).toHaveLength(2);
    const { f: f2, requests: r2 } = fakeFetch([0, 1, 2].map(() => json({ error: { message: 'Rate limit' } }, 429, { 'retry-after-ms': '1' })));
    await expect(chat(createAzureOpenAIClient(config(f2)), [{ role: 'user', content: 'x' }])).rejects.toMatchObject({ status: 429 });
    expect(r2).toHaveLength(2); // 最初 + 再試行 1 回
  });

  it('コンテンツ フィルター（入力 400・出力 finish_reason）を区別する', async () => {
    const { f } = fakeFetch([json({ error: { message: 'filtered', code: 'content_filter' } }, 400), json(completion('', 'content_filter'))]);
    const client = createAzureOpenAIClient(config(f));
    await expect(chat(client, [{ role: 'user', content: 'x' }])).rejects.toMatchObject({ where: 'prompt' });
    await expect(chat(client, [{ role: 'user', content: 'x' }])).rejects.toBeInstanceOf(ContentFilteredError);
  });

  it('エンドポイント・デプロイ名を検査する', () => {
    const { f } = fakeFetch([]);
    expect(() => createAzureOpenAIClient({ ...config(f), endpoint: 'https://api.openai.com' })).toThrow(/形式が不正/);
    expect(() => createAzureOpenAIClient({ ...config(f), deployment: '' })).toThrow(/deployment/);
  });
});

describe('streamChatText', () => {
  it('差分を順に返し、choices が空の chunk を読み飛ばし、最後に usage を返す', async () => {
    const chunk = (content: string | null, finish: string | null = null) => ({ id: 's', object: 'chat.completion.chunk', created: 0, model: 'gpt-4o', choices: [{ index: 0, delta: content === null ? {} : { content }, finish_reason: finish }] });
    const { f, requests } = fakeFetch([sse([
      { id: '', object: '', created: 0, model: '', choices: [], prompt_filter_results: [{ prompt_index: 0 }] },
      chunk('こん'), chunk('にち'), chunk('は'), chunk(null, 'stop'),
      { id: 's', object: 'chat.completion.chunk', created: 0, model: 'gpt-4o', choices: [], usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 } },
    ])]);
    const gen = streamChatText(createAzureOpenAIClient(config(f)), [{ role: 'user', content: 'hi' }]);
    const parts: string[] = [];
    let r = await gen.next();
    while (!r.done) { parts.push(r.value); r = await gen.next(); }
    expect(parts).toEqual(['こん', 'にち', 'は']);
    expect(r.value).toEqual({ promptTokens: 5, completionTokens: 3, totalTokens: 8 });
    expect(requests[0]!.body).toMatchObject({ stream: true, stream_options: { include_usage: true } });
  });

  it('出力のフィルターで止まったら例外', async () => {
    const { f } = fakeFetch([sse([{ id: 's', object: 'chat.completion.chunk', created: 0, model: 'm', choices: [{ index: 0, delta: { content: 'a' }, finish_reason: 'content_filter' }] }])]);
    const parts: string[] = [];
    await expect((async () => { for await (const p of streamChatText(createAzureOpenAIClient(config(f)), [{ role: 'user', content: 'x' }])) parts.push(p); })()).rejects.toBeInstanceOf(ContentFilteredError);
    expect(parts).toEqual(['a']);
  });
});
