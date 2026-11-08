import { readFile } from 'node:fs/promises';
import { callClaude, textOf, type ClaudeRequest } from './claudeClient';
import type { Schema } from './structuredOutput';
import { extractFromDocuments, type VisionCall } from './visionExtract';

// callClaude を VisionCall に包む（画像・PDF ブロックは ClaudeRequest の型より広いので as で渡す）
const call: VisionCall = async ({ system, messages }) =>
  textOf(await callClaude({ model: 'claude-sonnet-5-5', max_tokens: 2000, system, messages } as unknown as ClaudeRequest, { apiKey: process.env.ANTHROPIC_API_KEY! }));

type Invoice = { vendor: string | null; issueDate: string | null; total: number | null; items: { name: string; amount: number }[] };
const schema: Schema = {
  type: 'object', required: ['vendor', 'issueDate', 'total', 'items'],
  properties: {
    vendor: { type: 'string', nullable: true }, issueDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', nullable: true }, total: { type: 'integer', nullable: true },
    items: { type: 'array', items: { type: 'object', required: ['name', 'amount'], properties: { name: { type: 'string' }, amount: { type: 'integer' } } } },
  },
};

const pdf = new Uint8Array(await readFile('invoice.pdf'));
const invoice = await extractFromDocuments<Invoice>(call, [pdf], '請求書から取引先名・発行日・合計金額（税込）・明細を読み取ってください。', schema, {
  // 業務の検査: 明細の合計が請求の合計と合わなければ、読み間違いとして再依頼する
  validate: (v) => (v.total !== null && v.items.length > 0 && v.items.reduce((a, x) => a + x.amount, 0) !== v.total ? ['明細の合計と total が一致しません'] : []),
});
console.log(invoice); // 画面で人が確認・修正してから登録する
