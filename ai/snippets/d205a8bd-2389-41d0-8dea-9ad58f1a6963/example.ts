import { env, loadConfig } from './envConfig';

export const config = loadConfig({
  NODE_ENV: env.oneOf(['development', 'test', 'production'] as const)({ default: 'development' }),
  PORT: env.int({ default: 3000 }),
  DATABASE_URL: env.url({ required: true, secret: true }),
  JWT_SECRET: env.string({ required: true, secret: true }),
  ENABLE_SIGNUP: env.bool({ default: true }),
  CORS_ORIGINS: env.list({ default: [] }),
});
// 起動時に不足・不正をまとめて報告して終了する。config.PORT は number、config.NODE_ENV は 'development' | 'test' | 'production'
