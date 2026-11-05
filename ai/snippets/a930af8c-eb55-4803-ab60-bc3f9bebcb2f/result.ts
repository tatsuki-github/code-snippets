/**
 * result — Result<T, E> 型（エラーを値として扱う）
 *
 * 設計原則（Effective TypeScript 項目29）:
 * - 例外に依存しない型安全なエラーハンドリング
 * - タグ付きユニオンで Ok / Err を表現
 * - Railway-oriented programming パターン
 */

// ================================================================
// 型定義
// ================================================================

type Ok<T> = { readonly ok: true; readonly value: T };
type Err<E> = { readonly ok: false; readonly error: E };

export type Result<T, E = string> = Ok<T> | Err<E>;

// ================================================================
// コンストラクタ
// ================================================================

export const Result = {
  ok: <T, E = never>(value: T): Result<T, E> => ({ ok: true, value }),
  err: <T = never, E = string>(error: E): Result<T, E> => ({ ok: false, error }),
} as const;

// ================================================================
// 型ガード
// ================================================================

export function isOk<T, E>(result: Result<T, E>): result is Ok<T> {
  return result.ok;
}

export function isErr<T, E>(result: Result<T, E>): result is Err<E> {
  return !result.ok;
}

// ================================================================
// 変換ユーティリティ
// ================================================================

/**
 * Ok の値を変換する（Err はそのまま伝播）
 */
export function mapResult<T, U, E>(
  result: Result<T, E>,
  fn: (value: T) => U
): Result<U, E> {
  if (isOk(result)) return Result.ok(fn(result.value));
  return result;
}

/**
 * Err の値を変換する（Ok はそのまま伝播）
 */
export function mapError<T, E, F>(
  result: Result<T, E>,
  fn: (error: E) => F
): Result<T, F> {
  if (isErr(result)) return Result.err(fn(result.error));
  return result;
}

/**
 * Result を連鎖する（flatMap / chain）
 */
export function andThen<T, U, E>(
  result: Result<T, E>,
  fn: (value: T) => Result<U, E>
): Result<U, E> {
  if (isOk(result)) return fn(result.value);
  return result;
}

/**
 * 値を取り出す（Err の場合はフォールバック値を返す）
 */
export function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
  return isOk(result) ? result.value : fallback;
}

/**
 * 例外をキャッチして Result に変換する
 */
export function tryCatch<T>(fn: () => T): Result<T, string>;
export function tryCatch<T, E>(
  fn: () => T,
  mapErr: (e: unknown) => E
): Result<T, E>;
export function tryCatch<T, E = string>(
  fn: () => T,
  mapErr?: (e: unknown) => E
): Result<T, E | string> {
  try {
    return Result.ok(fn());
  } catch (e) {
    if (mapErr) return Result.err(mapErr(e));
    return Result.err(e instanceof Error ? e.message : String(e));
  }
}

/**
 * 非同期関数をキャッチして Result に変換する
 */
export async function tryCatchAsync<T>(
  fn: () => Promise<T>
): Promise<Result<T, string>>;
export async function tryCatchAsync<T, E>(
  fn: () => Promise<T>,
  mapErr: (e: unknown) => E
): Promise<Result<T, E>>;
export async function tryCatchAsync<T, E = string>(
  fn: () => Promise<T>,
  mapErr?: (e: unknown) => E
): Promise<Result<T, E | string>> {
  try {
    return Result.ok(await fn());
  } catch (e) {
    if (mapErr) return Result.err(mapErr(e));
    return Result.err(e instanceof Error ? e.message : String(e));
  }
}

// ================================================================
// 使用例
// ================================================================

/*
// 基本的な使用
function parseAge(input: string): Result<number> {
  const n = Number(input);
  if (!Number.isInteger(n) || n < 0 || n > 150) {
    return Result.err(`無効な年齢: ${input}`);
  }
  return Result.ok(n);
}

const result = parseAge("25");
if (isOk(result)) {
  console.log(result.value); // 25
}

// 連鎖
const processAge = (input: string) =>
  andThen(
    parseAge(input),
    (age) => age >= 18 ? Result.ok(age) : Result.err("18歳未満は利用できません")
  );

// 例外変換
const jsonResult = tryCatch(() => JSON.parse(invalidJson));
// → Result<unknown, string>

// 非同期
const userResult = await tryCatchAsync(() => api.fetchUser(id));
if (isOk(userResult)) {
  console.log(userResult.value.name);
} else {
  console.error(userResult.error);
}
*/
