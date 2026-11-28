/**
 * node-postgres（pg 8）の Pool で Drizzle ORM（0.45）を作る。Next.js（App Router）・サーバーレスの両方を想定。
 * - Pool は globalThis に 1 つだけ保持する（next dev のホットリロードでモジュールが読み直されても接続が増えない）。
 * - サーバーレス（Vercel Functions など）はインスタンスごとに Pool ができるため、max は小さく（既定 5）、
 *   アイドル接続は早めに閉じる。DB 側の接続上限 ÷ 同時インスタンス数を目安にし、可能なら PgBouncer / Supavisor
 *   （transaction モード）を前に置く。transaction モードの pooler では名前付きプリペアドステートメントと
 *   セッション変数（SET）が使えない点に注意。
 * - statement_timeout（1 文の上限）と idle_in_transaction_session_timeout（BEGIN のまま放置）をサーバー側で効かせる。
 * - TLS は既定で証明書を検証する（verify-full）。接続文字列の sslmode=… は pg が ssl 設定を上書きするため取り除き、
 *   sslMode で指定する。
 * - withTransaction: 直列化失敗（40001）・デッドロック（40P01）を指数バックオフで再試行する。
 *   再試行されるので、トランザクション内の処理は「DB 以外の副作用（メール送信・外部 API）」を持たないこと。
 * 前提: 環境変数 DATABASE_URL。サーバー専用（クライアント コンポーネントから import しない）。
 */
import { Pool, type PoolConfig } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgTransactionConfig } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import * as schema from './drizzleSchema';

export type Db = NodePgDatabase<typeof schema>;
/** db.transaction のコールバックが受け取る tx の型。 */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export const PgConnectionOptions = z.object({
  connectionString: z
    .string()
    .min(1, 'DATABASE_URL を設定してください')
    .refine((s) => /^postgres(ql)?:\/\//.test(s), 'postgres:// または postgresql:// で始まる接続文字列を指定してください'),
  /** 1 インスタンスあたりの最大接続数。サーバーレスは 1〜5、常駐サーバーは 10〜20 が目安。 */
  max: z.number().int().min(1).max(100).default(5),
  /** disable: 平文（ローカルの Docker だけ）。require: 暗号化のみ（証明書を検証しない）。verify-full: 検証する（既定）。 */
  sslMode: z.enum(['disable', 'require', 'verify-full']).default('verify-full'),
  /** 自己署名・クラウド固有の CA を使うときの PEM（例: RDS の global-bundle.pem の中身）。 */
  ca: z.string().optional(),
  statementTimeoutMs: z.number().int().min(100).max(600_000).default(15_000),
  idleInTransactionTimeoutMs: z.number().int().min(1_000).max(600_000).default(30_000),
  connectionTimeoutMs: z.number().int().min(100).max(60_000).default(5_000),
  idleTimeoutMs: z.number().int().min(1_000).max(600_000).default(10_000),
  applicationName: z.string().max(63).default('app'),
});
export type PgConnectionOptionsInput = z.input<typeof PgConnectionOptions>;

/** 接続文字列から TLS 関連のクエリを取り除く（pg は接続文字列の値で ssl 設定を上書きするため）。 */
export function stripSslParams(connectionString: string): string {
  const url = new URL(connectionString);
  for (const k of ['sslmode', 'ssl', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) url.searchParams.delete(k);
  return url.toString();
}

/** 検証済みの PoolConfig を作る（純粋関数。テストしやすいよう Pool の生成と分ける）。 */
export function buildPoolConfig(input: PgConnectionOptionsInput): PoolConfig {
  const o = PgConnectionOptions.parse(input);
  return {
    connectionString: stripSslParams(o.connectionString),
    max: o.max,
    ssl: o.sslMode === 'disable' ? false : o.sslMode === 'require' ? { rejectUnauthorized: false } : { rejectUnauthorized: true, ...(o.ca ? { ca: o.ca } : {}) },
    statement_timeout: o.statementTimeoutMs,
    idle_in_transaction_session_timeout: o.idleInTransactionTimeoutMs,
    // サーバーが応答しないときのクライアント側の上限（statement_timeout より少し長く）
    query_timeout: o.statementTimeoutMs + 5_000,
    connectionTimeoutMillis: o.connectionTimeoutMs,
    idleTimeoutMillis: o.idleTimeoutMs,
    // 長時間使い回した接続を定期的に作り直す（フェイルオーバー後の古い接続を残さない）
    maxLifetimeSeconds: 60 * 30,
    application_name: o.applicationName,
    // 処理が終わったら Node.js プロセスを終了させる（スクリプト・テスト用。常駐サーバーでも害はない）
    allowExitOnIdle: true,
  };
}

export function createPool(input: PgConnectionOptionsInput): Pool {
  const pool = new Pool(buildPoolConfig(input));
  // アイドル中の接続が切れたときの error を拾わないとプロセスが落ちる。Pool は該当接続を捨てて作り直す。
  pool.on('error', (err) => console.error('[pg] アイドル接続でエラーが発生しました', { message: err.message }));
  return pool;
}

export function createDb(pool: Pool): Db {
  return drizzle({ client: pool, schema });
}

const POOL_KEY = Symbol.for('app.db.pgPool');
const DB_KEY = Symbol.for('app.db.drizzle');
type Store = { [POOL_KEY]?: Pool; [DB_KEY]?: Db };
const store = globalThis as typeof globalThis & Store;

/**
 * アプリ全体で共有する Pool と Drizzle を返す（初回だけ作る）。
 * env は既定で process.env。DATABASE_URL と、任意で DATABASE_POOL_MAX / DATABASE_SSL_MODE / DATABASE_CA_PEM を読む。
 */
export function getDb(env: Record<string, string | undefined> = process.env): Db {
  const cached = store[DB_KEY];
  if (cached) return cached;
  const pool = createPool({
    connectionString: env.DATABASE_URL ?? '',
    max: env.DATABASE_POOL_MAX ? Number(env.DATABASE_POOL_MAX) : undefined,
    sslMode: (env.DATABASE_SSL_MODE as 'disable' | 'require' | 'verify-full' | undefined) ?? undefined,
    ca: env.DATABASE_CA_PEM,
  });
  const db = createDb(pool);
  store[POOL_KEY] = pool;
  store[DB_KEY] = db;
  return db;
}

/** 終了処理（スクリプトの最後・SIGTERM で呼ぶ）。次の getDb() で作り直される。 */
export async function closeDb(): Promise<void> {
  const pool = store[POOL_KEY];
  delete store[POOL_KEY];
  delete store[DB_KEY];
  if (pool) await pool.end();
}

/** エラー（Drizzle の DrizzleQueryError は cause に pg のエラーを持つ）から SQLSTATE を取り出す。 */
export function pgErrorCode(err: unknown): string | undefined {
  let e: unknown = err;
  for (let depth = 0; depth < 5 && e && typeof e === 'object'; depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

/** 一意制約違反（23505）なら制約名を返す。 */
export function uniqueViolation(err: unknown): { constraint: string | undefined } | null {
  if (pgErrorCode(err) !== '23505') return null;
  let e: unknown = err;
  for (let depth = 0; depth < 5 && e && typeof e === 'object'; depth++) {
    const c = (e as { constraint?: unknown }).constraint;
    if (typeof c === 'string') return { constraint: c };
    e = (e as { cause?: unknown }).cause;
  }
  return { constraint: undefined };
}

export const RETRYABLE_TX_CODES = new Set(['40001', '40P01']);

export interface TransactionOptions extends PgTransactionConfig {
  /** 最初の 1 回を含む試行回数（既定 3）。 */
  maxAttempts?: number;
  /** バックオフの基準（ミリ秒、既定 50）。attempt ごとに 2 倍 + ゆらぎ。 */
  baseDelayMs?: number;
  signal?: AbortSignal;
  /** テスト用。 */
  sleep?: (ms: number) => Promise<void>;
}

/** 呼び出し側の db でトランザクションを実行し、直列化失敗・デッドロックなら再試行する。 */
export async function withTransaction<T>(
  db: Pick<Db, 'transaction'>,
  fn: (tx: Tx, attempt: number) => Promise<T>,
  options: TransactionOptions = {},
): Promise<T> {
  const { maxAttempts = 3, baseDelayMs = 50, signal, sleep = defaultSleep, ...config } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts は 1 以上の整数にしてください');
  const txConfig = Object.keys(config).length ? config : undefined;
  for (let attempt = 1; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await db.transaction((tx) => fn(tx, attempt), txConfig);
    } catch (err) {
      const code = pgErrorCode(err);
      if (!code || !RETRYABLE_TX_CODES.has(code) || attempt >= maxAttempts) throw err;
      const delay = baseDelayMs * 2 ** (attempt - 1) * (0.5 + Math.random());
      await sleep(delay);
    }
  }
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
