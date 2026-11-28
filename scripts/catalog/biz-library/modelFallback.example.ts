import { ModelFallback } from './modelFallback';

const llm = new ModelFallback({ models: ['claude-sonnet-5-5', 'claude-haiku-5-5'], timeoutMs: 20_000 });

// 呼び出しは SDK に合わせて書く（signal を渡すとタイムアウトで中断できる）
async function summarize(text: string) {
  const { value, model } = await llm.run(async (name, signal) => {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: name, max_tokens: 512, messages: [{ role: 'user', content: `要約して: ${text}` }] }),
    });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    return res.json();
  });
  console.log('使ったモデル:', model);
  return value;
}
void summarize;
