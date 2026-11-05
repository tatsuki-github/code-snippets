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
  DOCS_DIR: env.string({ default: './data/documents' }),
  BACKUP_DIR: env.string({ default: './data/backup' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  PIN_PEPPER: env.string({ required: true, secret: true }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
  SCHEMA_DIR: env.string({ default: './db' }),
  PUBLIC_DIR: env.string({ default: './dist/public' }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');
if (config.PIN_PEPPER.length < 32) throw new Error('PIN_PEPPER は 32 文字以上にしてください（DB とは別の場所で管理し、紛失すると全員の暗証番号を再発行することになります）');

mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
mkdirSync(config.DOCS_DIR, { recursive: true });
mkdirSync(config.BACKUP_DIR, { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app, users } = buildApp({ db, jwtSecret: config.JWT_SECRET, pinPepper: config.PIN_PEPPER, docsDir: config.DOCS_DIR, publicDir: config.PUBLIC_DIR });

if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'admin');
  console.log(`admin created: ${config.ADMIN_EMAIL}`);
}

// 毎日 03:30 JST（18:30 UTC）に DB を安全にコピー（WAL 中でも整合したスナップショット）。書類（DOCS_DIR）は別途バックアップすること
let timer: ReturnType<typeof setTimeout>;
const scheduleBackup = () => {
  const t = new Date(); t.setUTCHours(18, 30, 0, 0); if (t.getTime() <= Date.now()) t.setUTCDate(t.getUTCDate() + 1);
  timer = setTimeout(() => {
    try { db.exec(`VACUUM INTO '${config.BACKUP_DIR.replace(/'/g, "''")}/app-${new Date().toISOString().slice(0, 10)}.db'`); } catch (e) { console.error('backup failed', e); }
    scheduleBackup();
  }, t.getTime() - Date.now());
};
scheduleBackup();

const { port, close } = await serve(app, { port: config.PORT, trustProxy: true });
shutdownOnSignal(async () => { clearTimeout(timer); await close(); db.close(); });
console.log(`listening on :${port}`);
