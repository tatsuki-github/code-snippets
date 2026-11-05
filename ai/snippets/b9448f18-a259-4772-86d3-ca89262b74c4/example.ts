import { callClaude, textOf } from './claudeClient';
import { generateStructured, type Schema } from './structuredOutput';

const schema = {
  type: 'object',
  required: ['category', 'urgency', 'summary'],
  additionalProperties: false,
  properties: { category: { enum: ['請求', '技術', 'その他'] }, urgency: { type: 'integer', minimum: 1, maximum: 5 }, summary: { type: 'string', maxLength: 100 } },
} satisfies Schema;

const ask = async (prompt: string) => textOf(await callClaude({ model: 'claude-sonnet-5-5', max_tokens: 512, messages: [{ role: 'user', content: prompt }] }, { apiKey: process.env.ANTHROPIC_API_KEY ?? '' }));
const ticket = await generateStructured<{ category: string; urgency: number; summary: string }>(ask, '次の問い合わせを分類してください: 請求書が二重に届きました', schema);
console.log(ticket);
