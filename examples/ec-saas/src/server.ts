import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { lookup } from 'node:dns/promises';
import { loadConfig, env } from './lib/envConfig';
import { serve, shutdownOnSignal } from './lib/nodeServer';
import { hashPassword } from './lib/passwordHash';
import { openDb } from './db';
import { buildApp } from './app';
import { stripePayments } from './payments';

const config = loadConfig({
  PORT: env.int({ default: 3000 }),
  DATABASE_PATH: env.string({ default: './data/app.db' }),
  SCHEMA_DIR: env.string({ default: './db' }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  STRIPE_SECRET_KEY: env.string({ required: true, secret: true }),
  ADMIN_EMAIL: env.string({ default: '' }),
  ADMIN_PASSWORD: env.string({ default: '', secret: true }),
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');
mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app, users, shop } = buildApp({
  db, jwtSecret: config.JWT_SECRET, payments: stripePayments(config.STRIPE_SECRET_KEY),
  resolve: async (host) => (await lookup(host, { all: true })).map((r) => r.address), // Webhook の宛先が内部 IP に解決されないか検査する
});

if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  users.createWithRole(config.ADMIN_EMAIL.toLowerCase(), await hashPassword(config.ADMIN_PASSWORD), 'admin');
  console.log(`admin created: ${config.ADMIN_EMAIL}`);
}
// 定期実行: 支払い期限切れの取り消し(1 分ごと)と Webhook 配信(10 秒ごと)。複数台にするときは同時に動いても二重送信しない作りになっている(貸し出し)
const timers = [
  setInterval(() => { try { shop.expireUnpaid(); } catch (e) { console.error('expireUnpaid failed', e); } }, 60_000),
  setInterval(() => { shop.deliverDue().catch((e) => console.error('deliverDue failed', e)); }, 10_000),
];
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true });
shutdownOnSignal(async () => { timers.forEach(clearInterval); await close(); db.close(); });
console.log(`listening on :${port}`);
