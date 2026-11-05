import { callClaude, textOf } from './claudeClient';
import { createLlmCache } from './llmCache';

const cache = createLlmCache<string>({ ttlMs: 10 * 60 * 1000 });
const request = { model: 'claude-sonnet-5-5', max_tokens: 200, temperature: 0, messages: [{ role: 'user' as const, content: '「ありがとう」の英訳は？' }], tenantId: 'acme' };
const { value, cached } = await cache.getOrCompute(request, async () => textOf(await callClaude(request, { apiKey: process.env.ANTHROPIC_API_KEY ?? '' })));
console.log(value, cached);
