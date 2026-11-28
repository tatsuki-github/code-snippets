/**
 * 使用例: scripts/db/migrate.ts と scripts/db/seed.ts を置き、package.json に次を足す。
 *   "db:generate": "drizzle-kit generate",
 *   "db:migrate":  "tsx --env-file=.env scripts/db/migrate.ts",
 *   "db:seed":     "tsx --env-file=.env scripts/db/seed.ts"
 * フォルダー構成（drizzle-kit generate が作るもの）:
 *   drizzle/0000_initial_schema.sql   … 同梱の 0000_initial_schema.sql と同じ形（文の区切りは --> statement-breakpoint）
 *   drizzle/meta/_journal.json        … 同梱の _journal.json と同じ形（migrator はこれを見て順に流す）
 *   drizzle/meta/0000_snapshot.json   … 次回の generate が差分を取るのに使う（消さない・手で直さない）
 * 生成された SQL は手で直してもよい（データ移行の UPDATE を足すなど）が、適用済みのファイルは書き換えない。
 * デプロイでは「マイグレーション → アプリの起動」の順にし、古いアプリが新しいスキーマでも動くよう、
 * 列の削除・改名は 2 回のリリースに分ける（追加 → 移行 → 旧列の削除）。
 */
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './drizzleSchema';
import { runMigrations } from './drizzleMigrateSeed';
import { seed } from './drizzleSeed';

// scripts/db/migrate.ts
export async function migrateMain(): Promise<void> {
  await runMigrations({
    connectionString: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL,
    migrationsFolder: './drizzle',
    ssl: process.env.DATABASE_SSL_MODE === 'disable' ? false : { rejectUnauthorized: true },
  });
}

// scripts/db/seed.ts（架空のデータだけを書く）
export async function seedMain(): Promise<void> {
  // アプリでは drizzleClient の getDb() を使ってよい。ここでは単独で動くよう Pool を直接作る
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const result = await seed(drizzle({ client: pool, schema }), {
      users: [
        { email: 'owner@example.com', displayName: '管理者（サンプル）' },
        { email: 'member@example.com', displayName: 'メンバー（サンプル）' },
      ],
      organizations: [
        {
          slug: 'demo',
          name: 'デモ組織',
          members: [
            { email: 'owner@example.com', role: 'owner' },
            { email: 'member@example.com', role: 'member' },
          ],
          projects: [{ name: 'サンプル案件', description: '開発用のデータ' }],
        },
      ],
    });
    console.info('シード完了', result);
  } finally {
    await pool.end();
  }
}

// 実行するファイルの末尾に書く:
// migrateMain().catch((e) => { console.error(e); process.exit(1); });
