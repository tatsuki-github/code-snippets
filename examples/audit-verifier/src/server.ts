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
  // ルールパッケージの署名鍵。DB・JWT 鍵とは別の値にし、DB と別の場所で保管する
  SIGNING_KEY: env.string({ required: true, secret: true }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
  ADMIN_TENANT: env.string({ default: 'default' }),
  SCHEMA_DIR: env.string({ default: './db' }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');
if (config.SIGNING_KEY.length < 32 || config.SIGNING_KEY === config.JWT_SECRET) throw new Error('SIGNING_KEY は 32 文字以上で、JWT_SECRET とは別の値にしてください');

mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
mkdirSync(config.BACKUP_DIR, { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app, users } = buildApp({ db, jwtSecret: config.JWT_SECRET, signingKey: config.SIGNING_KEY });
if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  users.createUser({ email: config.ADMIN_EMAIL.toLowerCase(), passwordHash: await hashPassword(config.ADMIN_PASSWORD), role: 'admin', tenantId: config.ADMIN_TENANT });
  console.log(`admin created: ${config.ADMIN_EMAIL}`);
}
// 毎日 03:30 JST に DB を安全にコピーする。履歴のアンカー（/api/audit/anchor）は DB の外にも別途保管すること
let timer: ReturnType<typeof setTimeout>;
const scheduleBackup = () => {
  const t = new Date(); t.setUTCHours(18, 30, 0, 0); if (t.getTime() <= Date.now()) t.setUTCDate(t.getUTCDate() + 1);
  timer = setTimeout(() => { try { db.exec(`VACUUM INTO '${config.BACKUP_DIR.replace(/'/g, "''")}/app-${new Date().toISOString().slice(0, 10)}.db'`); } catch (e) { console.error('backup failed', e); } scheduleBackup(); }, t.getTime() - Date.now());
};
scheduleBackup();
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true, maxBodyBytes: 5_500_000 });
shutdownOnSignal(async () => { clearTimeout(timer); await close(); db.close(); });
console.log(`listening on :${port}`);
