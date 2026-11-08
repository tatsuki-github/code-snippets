import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig, env } from './lib/envConfig';
import { serve, shutdownOnSignal } from './lib/nodeServer';
import { hashPassword } from './lib/passwordHash';
import { callClaude, textOf } from './lib/claudeClient';
import { openDb } from './db';
import { buildApp } from './app';
import { createTenant } from './repos';

const config = loadConfig({
  PORT: env.int({ default: 3000 }),
  DATABASE_PATH: env.string({ default: './data/app.db' }),
  SCHEMA_DIR: env.string({ default: './db' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  ANTHROPIC_API_KEY: env.string({ required: true, secret: true }),
  EMBEDDING_API_URL: env.string({ required: true }),
  EMBEDDING_API_KEY: env.string({ required: true, secret: true }),
  CLAUDE_MODEL: env.string({ default: 'claude-sonnet-5-5' }),
  PRICE_INPUT_PER_MTOK: env.number({ required: true }),   // 単価は必ず最新の料金表から設定する(コードに固定しない)
  PRICE_OUTPUT_PER_MTOK: env.number({ required: true }),
  ALLOWED_HOSTS: env.string({ default: '' }),              // 回答に出してよいリンク/画像のホスト(カンマ区切り)
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
  TENANT_NAME: env.string({ default: '最初のテナント' }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');

mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);

// 埋め込み API は提供元ごとに形式が違う。ここは「{ input: string[] } → { embeddings: number[][] }」を返す社内ゲートウェイを想定した例
const embed = async (texts: string[]) => {
  const res = await fetch(config.EMBEDDING_API_URL, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${config.EMBEDDING_API_KEY}` }, body: JSON.stringify({ input: texts }), signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`embedding failed: HTTP ${res.status}`);
  return ((await res.json()) as { embeddings: number[][] }).embeddings;
};
const llm = async (p: { system: string; user: string }) => {
  const r = await callClaude({ model: config.CLAUDE_MODEL, max_tokens: 1200, system: p.system, messages: [{ role: 'user', content: p.user }] }, { apiKey: config.ANTHROPIC_API_KEY, timeoutMs: 60_000 });
  return { text: textOf(r), usage: r.usage };
};

const { app, users } = buildApp({
  db, jwtSecret: config.JWT_SECRET, embed, llm,
  pricing: { inputPerMTok: config.PRICE_INPUT_PER_MTOK, outputPerMTok: config.PRICE_OUTPUT_PER_MTOK },
  limits: { perUserPerDayMicro: 500_000, perTenantPerMonthMicro: 20_000_000 },
  allowedHosts: config.ALLOWED_HOSTS.split(',').map((s) => s.trim()).filter(Boolean),
});

if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  const tenantId = crypto.randomUUID();
  createTenant(db, tenantId, config.TENANT_NAME);
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'admin', tenantId);
  console.log(`admin created: ${config.ADMIN_EMAIL}`);
}
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true });
shutdownOnSignal(async () => { await close(); db.close(); });
console.log(`listening on :${port}`);
