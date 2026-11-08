import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig, env } from './lib/envConfig';
import { serve, shutdownOnSignal } from './lib/nodeServer';
import { openDb } from './db';
import { buildApp } from './app';

const config = loadConfig({
  PORT: env.int({ default: 3000 }),
  DATABASE_PATH: env.string({ default: './data/app.db' }),
  SCHEMA_DIR: env.string({ default: './db' }),
  BASE_URL: env.string({ required: true }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  FIELD_KEY: env.string({ required: true, secret: true }),  // 32 バイトの鍵を base64 にした値(TOTP の秘密鍵・チャネルシークレットの暗号化用。DB とは別の場所で管理する)
});
if (config.JWT_SECRET.length < 32) throw new Error('JWT_SECRET は 32 文字以上にしてください');
mkdirSync(dirname(config.DATABASE_PATH), { recursive: true });
const db = openDb(config.DATABASE_PATH, config.SCHEMA_DIR);
const { app } = buildApp({ db, jwtSecret: config.JWT_SECRET, baseUrl: config.BASE_URL, encryptionKeys: [{ id: 'k1', key: config.FIELD_KEY }], activeKeyId: 'k1' });
const { port, close } = await serve(app, { port: config.PORT, trustProxy: true });
shutdownOnSignal(async () => { await close(); db.close(); });
console.log(`listening on :${port}`);
