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
  SCHEMA_DIR: env.string({ default: './db' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  FIELD_ENCRYPTION_KEY: env.string({ required: true, secret: true }), // base64 の 32 バイト(被検者の識別子の暗号化)
  BLIND_INDEX_SECRET: env.string({ required: true, secret: true }),   // 暗号鍵とは別の秘密(完全一致検索の索引)
  LEASE_SECONDS: env.int({ default: 300 }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');
mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app, users } = buildApp({ db, jwtSecret: config.JWT_SECRET, cipherKey: config.FIELD_ENCRYPTION_KEY, indexSecret: config.BLIND_INDEX_SECRET, leaseMs: config.LEASE_SECONDS * 1000 });
if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'admin');
  console.log(`admin created: ${config.ADMIN_EMAIL}`);
}
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true });
shutdownOnSignal(async () => { await close(); db.close(); });
console.log(`listening on :${port}`);
