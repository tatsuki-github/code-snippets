/**
 * drizzle-kit（0.31）の設定。プロジェクトのルートに drizzle.config.ts として置く。
 * - npx drizzle-kit generate: スキーマの差分からマイグレーション SQL（./drizzle/0000_*.sql と meta/）を作る。
 * - npx drizzle-kit migrate: 生成済みの SQL を順に適用する（本番は drizzleMigrateSeed の migrate スクリプトでもよい）。
 * - drizzle-kit push は開発用（履歴が残らない）。本番 DB には使わない。
 * 接続先は環境変数 DATABASE_URL（generate だけなら接続しないが、migrate / push / studio は接続する）。
 * マイグレーション用には DDL の権限を持つ接続（Supabase / Neon なら pooler ではない直接接続）を使う。
 */
import { defineConfig } from 'drizzle-kit';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL を設定してください（例: .env.local から読み込む）');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url },
  // 実行される SQL を表示し、push では確認を求める
  verbose: true,
  strict: true,
  // 適用済みの記録先。アプリの migrate スクリプトと同じ値にする
  migrations: { table: '__drizzle_migrations', schema: 'drizzle' },
});
