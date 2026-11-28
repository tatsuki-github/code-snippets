/**
 * Prisma（7 系）と組み合わせて使う、生成クライアントに依存しない汎用の部品。Prisma のパッケージは import しない
 * （型は構造で判定する）ので、生成前・別の ORM と共存するコードからも使える。
 * - createSingleton: Next.js の開発時ホットリロードで PrismaClient（＝接続プール）が増えないよう globalThis に 1 つだけ保持する。
 * - Prisma のエラーコードの判定: P2002（一意制約）・P2025（対象なし）・P2003（外部キー）・P2034（書き込み競合・デッドロック）・
 *   P2024（プールの接続待ちタイムアウト）など。HTTP の状態コードへの対応付けと、P2034 の再試行。
 * 注意: Prisma 7 で driver adapter（@prisma/adapter-pg）を使うと、P2002 の meta.target が入らず
 *   meta.driverAdapterError.cause.constraint に制約の情報が入る版がある。uniqueViolationTarget は両方を見る。
 */

/**
 * key ごとに 1 つだけ値を作る。既定では本番でも globalThis に置く（サーバーレスの 1 インスタンス内で使い回す）。
 * 本番でモジュールのスコープに任せたい場合は cacheInProduction: false。
 */
export function createSingleton<T>(key: string, factory: () => T, options: { cacheInProduction?: boolean; env?: string } = {}): T {
  if (!/^[\w.:-]{1,100}$/.test(key)) throw new Error(`key の形式が不正です: ${key}`);
  const sym = Symbol.for(`app.singleton.${key}`);
  const store = globalThis as unknown as Record<symbol, T | undefined>;
  const existing = store[sym];
  if (existing !== undefined) return existing;
  const value = factory();
  const env = options.env ?? process.env.NODE_ENV;
  if (env !== 'production' || options.cacheInProduction !== false) store[sym] = value;
  return value;
}

/** テスト・終了処理用。保持している値を捨てる（接続の切断は呼び出し側で $disconnect する）。 */
export function resetSingleton(key: string): void {
  delete (globalThis as unknown as Record<symbol, unknown>)[Symbol.for(`app.singleton.${key}`)];
}

/** PrismaClientKnownRequestError の構造（クラスを import せずに判定する）。 */
export interface PrismaKnownErrorLike {
  name: string;
  code: string;
  message: string;
  meta?: Record<string, unknown>;
  clientVersion?: string;
}

export function isPrismaKnownError(err: unknown): err is PrismaKnownErrorLike {
  if (!err || typeof err !== 'object') return false;
  const e = err as Partial<PrismaKnownErrorLike>;
  return typeof e.code === 'string' && /^P\d{4}$/.test(e.code) && (e.name === 'PrismaClientKnownRequestError' || 'clientVersion' in e);
}

export const isUniqueViolation = (err: unknown): err is PrismaKnownErrorLike => isPrismaKnownError(err) && err.code === 'P2002';
export const isRecordNotFound = (err: unknown): err is PrismaKnownErrorLike => isPrismaKnownError(err) && err.code === 'P2025';
export const isForeignKeyViolation = (err: unknown): err is PrismaKnownErrorLike => isPrismaKnownError(err) && err.code === 'P2003';
export const isTransactionConflict = (err: unknown): err is PrismaKnownErrorLike => isPrismaKnownError(err) && err.code === 'P2034';

/** P2002 の対象（列名またはフィールド名）を返す。分からなければ空配列。 */
export function uniqueViolationTarget(err: unknown): string[] {
  if (!isUniqueViolation(err)) return [];
  const meta = err.meta ?? {};
  const target = meta.target;
  if (Array.isArray(target)) return target.filter((t): t is string => typeof t === 'string');
  if (typeof target === 'string') return [target];
  const fields = (meta.driverAdapterError as { cause?: { constraint?: { fields?: unknown } } } | undefined)?.cause?.constraint?.fields;
  if (Array.isArray(fields)) return fields.filter((t): t is string => typeof t === 'string').map((f) => f.replace(/^"|"$/g, ''));
  return [];
}

export interface HttpErrorShape {
  status: number;
  body: { error: { code: string; message: string; fields?: string[] } };
}

/**
 * Prisma のエラーを API の応答の形にする。Prisma のエラーでなければ null（呼び出し側で 500 にする）。
 * 利用者へのメッセージには SQL や制約名を含めない（内部構造を漏らさない）。詳細はサーバーのログに出す。
 */
export function prismaErrorToHttp(err: unknown): HttpErrorShape | null {
  if (!isPrismaKnownError(err)) return null;
  const make = (status: number, code: string, message: string, fields?: string[]): HttpErrorShape => ({
    status,
    body: { error: { code, message, ...(fields && fields.length ? { fields } : {}) } },
  });
  switch (err.code) {
    case 'P2002':
      return make(409, 'conflict', 'すでに登録されています', uniqueViolationTarget(err));
    case 'P2025':
    case 'P2001':
      return make(404, 'not_found', '対象が見つかりません');
    case 'P2003':
      return make(409, 'foreign_key', '関連するデータがあるため操作できません');
    case 'P2000':
    case 'P2006':
    case 'P2011':
      return make(400, 'invalid_input', '入力の値が不正です');
    case 'P2034':
      return make(409, 'conflict_retry', '同時に更新されました。もう一度お試しください');
    case 'P2024':
      return make(503, 'db_busy', 'データベースが混み合っています。しばらくしてからお試しください');
    default:
      return make(500, 'db_error', 'データベースでエラーが発生しました');
  }
}

/**
 * P2034（書き込み競合・デッドロック。Serializable の $transaction で起きる）なら再試行する。
 * fn は DB 以外の副作用を持たないこと（再実行される）。
 */
export async function retryOnTransactionConflict<T>(
  fn: (attempt: number) => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  const { maxAttempts = 3, baseDelayMs = 50, sleep = (ms) => new Promise<void>((r) => setTimeout(r, ms)) } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts は 1 以上の整数にしてください');
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (!isTransactionConflict(err) || attempt >= maxAttempts) throw err;
      await sleep(baseDelayMs * 2 ** (attempt - 1) * (0.5 + Math.random()));
    }
  }
}
