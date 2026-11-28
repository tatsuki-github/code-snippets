/**
 * drizzle-kit generate が出したマイグレーション（drizzle/0000_*.sql と drizzle/meta/_journal.json）を、
 * drizzle-orm/node-postgres/migrator でアプリ側から適用する（CI / デプロイ前のジョブ / コンテナ起動時）。
 * - 複数のインスタンスが同時に起動しても二重に適用しないよう、セッション単位の advisory lock を取ってから migrate する。
 * - lock_timeout で「長いロック待ちでテーブルを止める」事故を防ぐ。DDL が待たされたら失敗させて再実行する。
 * - 適用済みの記録は drizzle.__drizzle_migrations（drizzle.config.ts の migrations と同じ値にする）。
 * - Drizzle の migrator は「最後に適用した when より新しいもの」だけを流す。ブランチをまたいで古い when の
 *   マイグレーションを後から足すと適用されないので、マージ後に generate し直す。
 * - 1 つのトランザクションで全件を流す（途中で失敗すれば全部戻る）。CREATE INDEX CONCURRENTLY のように
 *   トランザクション内で実行できない文は、別の手順で流す。
 * 接続には DDL 権限のある直接接続（pooler の transaction モードではない）を使う。
 */
import { Client, type ClientConfig } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

export interface RunMigrationsOptions {
  /** 例: process.env.DATABASE_URL（マイグレーション用の直接接続）。 */
  connectionString?: string;
  /** 接続済みでない pg の Client を渡す（テスト・独自設定用）。渡したときは connectionString より優先。 */
  client?: Pick<Client, 'connect' | 'query' | 'end'>;
  /** drizzle-kit の out（既定 ./drizzle）。meta/_journal.json を含むフォルダー。 */
  migrationsFolder?: string;
  migrationsTable?: string;
  migrationsSchema?: string;
  /** advisory lock のキー（アプリごとに固定の整数）。同じ DB を共有する別アプリと衝突させない。 */
  lockKey?: number;
  /** 他のインスタンスのマイグレーション終了（advisory lock）を待つ上限（既定 '5min'）。 */
  advisoryLockTimeout?: string;
  /** DDL がテーブルのロックを待つ上限（既定 '10s'）。超えたら失敗させ、空いている時間に再実行する。 */
  lockTimeout?: string;
  /** 1 文の上限（既定 '5min'）。大きな表の作り直しがあるなら延ばす。 */
  statementTimeout?: string;
  ssl?: ClientConfig['ssl'];
  log?: (message: string) => void;
}

const DURATION = /^\d+(ms|s|min|h)?$/;

export async function runMigrations(options: RunMigrationsOptions): Promise<void> {
  const {
    migrationsFolder = './drizzle',
    migrationsTable = '__drizzle_migrations',
    migrationsSchema = 'drizzle',
    lockKey = 72_530_001,
    advisoryLockTimeout = '5min',
    lockTimeout = '10s',
    statementTimeout = '5min',
    log = (m) => console.info(m),
  } = options;
  if (!Number.isSafeInteger(lockKey)) throw new RangeError('lockKey は整数にしてください');
  for (const v of [advisoryLockTimeout, lockTimeout, statementTimeout]) {
    if (!DURATION.test(v)) throw new Error(`時間は 10s や 5min の形で指定してください: ${v}`);
  }
  if (!options.client && !options.connectionString) throw new Error('connectionString（DATABASE_URL）を指定してください');

  const client = options.client ?? new Client({ connectionString: options.connectionString, ssl: options.ssl, application_name: 'migrate' });
  await client.connect();
  let locked = false;
  try {
    // SET はパラメーターを取れないため、上で形式を検証した値だけを埋め込む
    await client.query(`set lock_timeout = '${advisoryLockTimeout}'`);
    log('マイグレーションのロックを待っています…');
    await client.query('select pg_advisory_lock($1)', [lockKey]);
    locked = true;
    await client.query(`set lock_timeout = '${lockTimeout}'`);
    await client.query(`set statement_timeout = '${statementTimeout}'`);
    const started = Date.now();
    await migrate(drizzle({ client: client as Client }), { migrationsFolder, migrationsTable, migrationsSchema });
    log(`マイグレーションを適用しました（${Date.now() - started} ms）`);
  } finally {
    try {
      if (locked) await client.query('select pg_advisory_unlock($1)', [lockKey]);
    } finally {
      await client.end();
    }
  }
}
