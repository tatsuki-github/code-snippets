import { callClaude, textOf } from './claudeClient';
import { answerWithSources } from './rag';

const result = await answerWithSources('返品の期限は？', {
  retrieve: async () => [{ id: 'doc1', title: '返品規定', text: '商品到着後 14 日以内であれば返品できます。' }], // ベクトル検索の結果に置き換える
  generate: async ({ system, user }) => textOf(await callClaude({ model: 'claude-sonnet-5-5', max_tokens: 800, system, messages: [{ role: 'user', content: user }] }, { apiKey: process.env.ANTHROPIC_API_KEY ?? '' })),
});
console.log(result.answer, result.grounded, result.cited.map((s) => s.title));
