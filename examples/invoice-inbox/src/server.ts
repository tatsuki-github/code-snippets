import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig, env } from './lib/envConfig';
import { serve, shutdownOnSignal } from './lib/nodeServer';
import { hashPassword } from './lib/passwordHash';
import { callClaude, textOf } from './lib/claudeClient';
import { extractFromDocuments, type VisionCall } from './lib/visionExtract';
import type { Schema } from './lib/structuredOutput';
import { openDb } from './db';
import { buildApp } from './app';
import type { Fields } from './domain';

const config = loadConfig({
  PORT: env.int({ default: 3000 }),
  DATABASE_PATH: env.string({ default: './data/app.db' }),
  SCHEMA_DIR: env.string({ default: './db' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  ANTHROPIC_API_KEY: env.string({ required: true, secret: true }),
  CLAUDE_MODEL: env.string({ default: 'claude-sonnet-5-5' }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');
mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);

const call: VisionCall = async ({ system, messages }) =>
  textOf(await callClaude({ model: config.CLAUDE_MODEL, max_tokens: 3000, system, messages } as never, { apiKey: config.ANTHROPIC_API_KEY, timeoutMs: 90_000 }));
const schema: Schema = {
  type: 'object', required: ['vendorName', 'registrationNo', 'invoiceNo', 'issueDate', 'dueDate', 'lines', 'total'],
  properties: {
    vendorName: { type: 'string', nullable: true }, registrationNo: { type: 'string', nullable: true }, invoiceNo: { type: 'string', nullable: true },
    issueDate: { type: 'string', nullable: true, pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, dueDate: { type: 'string', nullable: true, pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, total: { type: 'integer', nullable: true },
    lines: { type: 'array', items: { type: 'object', required: ['description', 'amount', 'taxRate'], properties: { description: { type: 'string' }, amount: { type: 'integer' }, taxRate: { type: 'integer', enum: [8, 10] } } } },
  },
};
const extract = (file: { bytes: Uint8Array }) =>
  extractFromDocuments<Fields>(call, [file.bytes], '請求書から、発行者名・適格請求書発行事業者の登録番号(T+13桁)・請求書番号・発行日・支払期日・明細(税抜金額と税率 8 または 10)・請求合計(税込)を読み取ってください。', schema);

const { app, users } = buildApp({ db, jwtSecret: config.JWT_SECRET, extract });
if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'admin');
  console.log(`admin created: ${config.ADMIN_EMAIL}`);
}
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true });
shutdownOnSignal(async () => { await close(); db.close(); });
console.log(`listening on :${port}`);
