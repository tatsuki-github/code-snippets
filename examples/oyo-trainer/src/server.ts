import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig, env } from './lib/envConfig';
import { serve, shutdownOnSignal } from './lib/nodeServer';
import { hashPassword } from './lib/passwordHash';
import { openDb } from './db';
import { buildApp } from './app';

const config = loadConfig({
  PORT: env.int({ default: 3000 }),
  DATABASE_PATH: env.string({ default: './data/app.db' }),
  BACKUP_DIR: env.string({ default: './data/backup' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  ANTHROPIC_API_KEY: env.string({ required: true, secret: true }),
  ANTHROPIC_BASE_URL: env.string({ default: '' }),
  CLAUDE_MODEL: env.string({ default: 'claude-sonnet-5-5' }),
  // 単価は変更されるので、コードに固定せず環境変数で渡す（USD / 100 万トークン）
  PRICE_INPUT_PER_MTOK: env.number({ required: true }),
  PRICE_OUTPUT_PER_MTOK: env.number({ required: true }),
  DAILY_BUDGET_USD: env.number({ default: 1 }),
  MONTHLY_BUDGET_USD: env.number({ default: 100 }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
  SCHEMA_DIR: env.string({ default: './db' }),
  PUBLIC_DIR: env.string({ default: './dist/public' }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');

mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
mkdirSync(config.BACKUP_DIR, { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app, users } = buildApp({
  db, jwtSecret: config.JWT_SECRET, publicDir: config.PUBLIC_DIR,
  llm: { apiKey: config.ANTHROPIC_API_KEY, baseUrl: config.ANTHROPIC_BASE_URL || undefined, model: config.CLAUDE_MODEL, pricing: { inputPerMTok: config.PRICE_INPUT_PER_MTOK, outputPerMTok: config.PRICE_OUTPUT_PER_MTOK }, dailyBudgetUsd: config.DAILY_BUDGET_USD, monthlyBudgetUsd: config.MONTHLY_BUDGET_USD },
});
if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'manager');
  console.log(`manager created: ${config.ADMIN_EMAIL}`);
}
let timer: ReturnType<typeof setTimeout>;
const scheduleBackup = () => {
  const t = new Date(); t.setUTCHours(18, 30, 0, 0); if (t.getTime() <= Date.now()) t.setUTCDate(t.getUTCDate() + 1);
  timer = setTimeout(() => { try { db.exec(`VACUUM INTO '${config.BACKUP_DIR.replace(/'/g, "''")}/app-${new Date().toISOString().slice(0, 10)}.db'`); } catch (e) { console.error('backup failed', e); } scheduleBackup(); }, t.getTime() - Date.now());
};
scheduleBackup();
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true, shutdownTimeoutMs: 30_000 });
shutdownOnSignal(async () => { clearTimeout(timer); await close(); db.close(); });
console.log(`listening on :${port}`);
