import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig, env } from './lib/envConfig';
import { serve, shutdownOnSignal } from './lib/nodeServer';
import { hashPassword } from './lib/passwordHash';
import { openDb } from './db';
import { buildApp } from './app';
import { normalizeCompanyName } from './lib/kana';

const config = loadConfig({
  PORT: env.int({ default: 3000 }),
  DATABASE_PATH: env.string({ default: './data/app.db' }),
  SCHEMA_DIR: env.string({ default: './db' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  OPERATOR_NAME: env.string({ default: '運営会社' }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');
mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app, users } = buildApp({ db, jwtSecret: config.JWT_SECRET });

if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  const orgId = crypto.randomUUID();
  db.prepare("INSERT INTO organizations (id, kind, name, name_key) VALUES (?, 'operator', ?, ?)").run(orgId, config.OPERATOR_NAME, normalizeCompanyName(config.OPERATOR_NAME));
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'admin', orgId);
  console.log(`operator admin created: ${config.ADMIN_EMAIL}`);
}
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true });
shutdownOnSignal(async () => { await close(); db.close(); });
console.log(`listening on :${port}`);
