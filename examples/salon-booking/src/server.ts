import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig, env } from './lib/envConfig';
import { serve, shutdownOnSignal } from './lib/nodeServer';
import { hashPassword } from './lib/passwordHash';
import { nextRun } from './lib/cron';
import { openDb } from './db';
import { buildApp } from './app';
import { expireHolds } from './booking';
import { runNotifications } from './notify';

const config = loadConfig({
  PORT: env.int({ default: 3000 }),
  DATABASE_PATH: env.string({ default: './data/app.db' }),
  BACKUP_DIR: env.string({ default: './data/backup' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  PUBLIC_URL: env.string({ required: true }),
  STRIPE_SECRET_KEY: env.string({ required: true, secret: true }),
  STRIPE_WEBHOOK_SECRET: env.string({ required: true, secret: true }),
  LINE_CHANNEL_SECRET: env.string({ default: '', secret: true }),
  LINE_CHANNEL_TOKEN: env.string({ default: '', secret: true }),
  RESEND_API_KEY: env.string({ default: '', secret: true }),
  MAIL_FROM: env.string({ default: '' }),
  INVOICE_REG_NUMBER: env.string({ default: '' }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
  SCHEMA_DIR: env.string({ default: './db' }),
  PUBLIC_DIR: env.string({ default: './dist/public' }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');

mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
mkdirSync(config.BACKUP_DIR, { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app, users, deps } = buildApp({
  db, jwtSecret: config.JWT_SECRET, publicUrl: config.PUBLIC_URL, publicDir: config.PUBLIC_DIR,
  stripe: { apiKey: config.STRIPE_SECRET_KEY, webhookSecret: config.STRIPE_WEBHOOK_SECRET },
  line: config.LINE_CHANNEL_SECRET ? { channelSecret: config.LINE_CHANNEL_SECRET, token: config.LINE_CHANNEL_TOKEN } : undefined,
  invoiceRegNumber: config.INVOICE_REG_NUMBER || undefined,
});

if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'owner');
  console.log(`owner created: ${config.ADMIN_EMAIL}`);
}

// 定期処理: 仮押さえの解放と通知送信（30 秒ごと）、毎日 03:30 JST に DB バックアップ
let busy = false;
const tick = setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    expireHolds(deps);
    await runNotifications({
      db, now: deps.now,
      line: config.LINE_CHANNEL_TOKEN ? { token: config.LINE_CHANNEL_TOKEN } : undefined,
      mail: config.RESEND_API_KEY ? { apiKey: config.RESEND_API_KEY, from: config.MAIL_FROM } : undefined,
    });
  } catch (e) { console.error('worker error', e); } finally { busy = false; }
}, 30_000);
let backupTimer: ReturnType<typeof setTimeout>;
const scheduleBackup = () => {
  const at = nextRun('30 18 * * *', new Date(), { utc: true }); // 18:30 UTC = 03:30 JST
  backupTimer = setTimeout(() => {
    try { db.exec(`VACUUM INTO '${config.BACKUP_DIR.replace(/'/g, "''")}/app-${new Date().toISOString().slice(0, 10)}.db'`); } catch (e) { console.error('backup failed', e); }
    scheduleBackup();
  }, at!.getTime() - Date.now());
};
scheduleBackup();

const { port, close } = await serve(app, { port: config.PORT, trustProxy: true });
shutdownOnSignal(async () => { clearInterval(tick); clearTimeout(backupTimer); await close(); db.close(); });
console.log(`listening on :${port}`);
