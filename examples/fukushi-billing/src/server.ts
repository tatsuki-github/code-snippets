import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig, env } from './lib/envConfig';
import { serve, shutdownOnSignal } from './lib/nodeServer';
import { hashPassword } from './lib/passwordHash';
import { openDb } from './db';
import { buildApp } from './app';
import { createPii } from './pii';

const config = loadConfig({
  PORT: env.int({ default: 3000 }),
  DATABASE_PATH: env.string({ default: './data/app.db' }),
  BACKUP_DIR: env.string({ default: './data/backup' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  // 暗号鍵は「鍵ID:base64(32バイト)」をカンマ区切りで。例: k2025:xxxx,k2026:yyyy （openssl rand -base64 32 で作る）。古い鍵を消すと、その鍵で暗号化したデータは読めなくなる
  PII_KEYS: env.string({ required: true, secret: true }),
  PII_ACTIVE_KEY: env.string({ required: true }),
  PII_INDEX_SECRET: env.string({ required: true, secret: true }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
  SCHEMA_DIR: env.string({ default: './db' }),
  PUBLIC_DIR: env.string({ default: './dist/public' }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');
if (config.PII_INDEX_SECRET.length < 32 || config.PII_INDEX_SECRET === config.JWT_SECRET) throw new Error('PII_INDEX_SECRET は 32 文字以上で、JWT_SECRET とは別の値にしてください');
const keys = config.PII_KEYS.split(',').map((p) => { const i = p.indexOf(':'); return { id: p.slice(0, i), key: p.slice(i + 1) }; });
const pii = createPii(keys, config.PII_ACTIVE_KEY, config.PII_INDEX_SECRET); // 鍵の形式が不正なら、ここで起動に失敗する

mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
mkdirSync(config.BACKUP_DIR, { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app, users } = buildApp({ db, jwtSecret: config.JWT_SECRET, pii, publicDir: config.PUBLIC_DIR });
if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'admin');
  console.log(`admin created: ${config.ADMIN_EMAIL}`);
}
// 毎日 03:30 JST に DB を安全にコピー。バックアップも暗号化済みの個人情報を含む（鍵は別に保管すること）
let timer: ReturnType<typeof setTimeout>;
const scheduleBackup = () => {
  const t = new Date(); t.setUTCHours(18, 30, 0, 0); if (t.getTime() <= Date.now()) t.setUTCDate(t.getUTCDate() + 1);
  timer = setTimeout(() => { try { db.exec(`VACUUM INTO '${config.BACKUP_DIR.replace(/'/g, "''")}/app-${new Date().toISOString().slice(0, 10)}.db'`); } catch (e) { console.error('backup failed', e); } scheduleBackup(); }, t.getTime() - Date.now());
};
scheduleBackup();
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true, maxBodyBytes: 10_500_000 });
shutdownOnSignal(async () => { clearTimeout(timer); await close(); db.close(); });
console.log(`listening on :${port}`);
