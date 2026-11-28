/**
 * 使用例: lib/env.ts
 *   - サーバー: import { env } from '@/lib/env'; env.DATABASE_URL
 *   - クライアント: env.NEXT_PUBLIC_SITE_URL は読める。env.DATABASE_URL は例外になる。
 * 起動時に検証したいなら instrumentation.ts:
 *   export async function register() { await import('./lib/env'); }
 * ビルド時に検証したいなら next.config.ts の先頭で import './lib/env';
 */
import { z } from 'zod';
import { createEnv } from './env';

export const env = createEnv({
  server: {
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    SESSION_SECRET: z.string().min(32, '32 文字以上にしてください'),
    // 数値・真偽値は文字列から変換する（'false' を true にしない）
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    FEATURE_BETA: z.stringbool().default(false),
    ANTHROPIC_API_KEY: z.string().startsWith('sk-ant-').optional(),
  },
  client: {
    NEXT_PUBLIC_SITE_URL: z.url(),
    NEXT_PUBLIC_SENTRY_DSN: z.url().optional(),
  },
  // NEXT_PUBLIC_ はこの字面のまま書く（ビルド時に値へ置き換わる）
  clientRuntimeEnv: {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  },
  skipValidation: process.env.SKIP_ENV_VALIDATION === '1',
});

// 型: env.PORT は number、env.FEATURE_BETA は boolean、env.ANTHROPIC_API_KEY は string | undefined
export const isProduction = env.NODE_ENV === 'production';
