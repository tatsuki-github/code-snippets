import { callClaude, cachedSystem, ClaudeApiError, textOf } from './claudeClient';

try {
  const res = await callClaude(
    { model: 'claude-sonnet-5-5', max_tokens: 1024, system: cachedSystem('あなたは社内ヘルプデスクです。簡潔に日本語で答えます。'), messages: [{ role: 'user', content: '経費精算の締め日はいつ？' }] },
    { apiKey: process.env.ANTHROPIC_API_KEY ?? '', maxRetries: 3, timeoutMs: 60_000 },
  );
  console.log(textOf(res), res.usage);
} catch (e) {
  if (e instanceof ClaudeApiError) console.error(e.status, e.type, e.requestId); // API キーはブラウザへ渡さず、必ずサーバー側から呼ぶ
}
