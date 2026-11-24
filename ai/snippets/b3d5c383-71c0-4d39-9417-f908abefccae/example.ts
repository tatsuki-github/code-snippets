import { createLlmRateLimiter } from './llmRateLimiter';

// 組織の上限（Console の Limits で確認した値）。複数の処理で 1 つの limiter を共有する
const limiter = createLlmRateLimiter({ requestsPerMinute: 50, inputTokensPerMinute: 400_000, outputTokensPerMinute: 80_000 });

// 実際の呼び出しの代わり（本番は @anthropic-ai/sdk の client.messages.create(...).withResponse() で
// data.usage と response.headers を受け取る）
async function callModel(doc: string) {
  return { usage: { input_tokens: Math.ceil(doc.length * 0.8), output_tokens: 300 }, headers: new Headers({ 'anthropic-ratelimit-requests-remaining': '48' }) };
}

const docs = Array.from({ length: 5 }, (_, i) => `第${i + 1}章 ……（長い本文）`.repeat(200));
await Promise.all(
  docs.map(async (doc) => {
    // 入力は文字数から見積もり、出力は max_tokens ではなく想定の長さで予約する
    const ticket = await limiter.acquire({ inputTokens: Math.ceil(doc.length * 0.8), outputTokens: 500 });
    try {
      const { usage, headers } = await callModel(doc);
      ticket.settle({ inputTokens: usage.input_tokens, outputTokens: usage.output_tokens });
      limiter.updateFromHeaders(headers);
    } catch (e) {
      ticket.cancel();
      throw e;
    }
  }),
);
console.log(limiter.snapshot());
