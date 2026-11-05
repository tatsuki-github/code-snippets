/**
 * promise — 非同期処理ユーティリティ
 *
 * 外部ライブラリ不要の純粋関数集。
 *
 * 収録関数:
 * - sleep          : 指定ミリ秒待機
 * - withTimeout    : タイムアウト付き Promise ラッパー
 * - mapAsync       : 並列数制限付き配列の非同期マップ
 * - allWithErrors  : Promise.allSettled の型付きラッパー
 * - deferred       : 外部から resolve/reject できる Promise を作成
 * - retry          : Promise の指数バックオフリトライ
 * - memoizeAsync   : 非同期関数の結果をキャッシュ
 * - createQueue    : 並列数制限付きタスクキュー
 */

// ================================================================
// 基本
// ================================================================

/**
 * 指定ミリ秒待機する
 *
 * @example
 * await sleep(1000); // 1秒待つ
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * タイムアウト付きで Promise を実行する。タイムアウトすると rejectError を throw。
 *
 * @example
 * await withTimeout(fetch("/api/data"), 5000); // 5秒でタイムアウト
 * await withTimeout(longTask(), 3000, new Error("処理がタイムアウトしました"));
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutError: Error = new Error(`タイムアウト: ${ms}ms を超えました`),
): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(timeoutError), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer!));
}

// ================================================================
// 並列処理
// ================================================================

/**
 * 並列数を制限しながら配列の非同期マップを実行する
 *
 * @example
 * // 最大 3 並列で 100 件の画像を圧縮する
 * const results = await mapAsync(imageUrls, processImage, 3);
 *
 * // 制限なし（全並列）
 * const results = await mapAsync(items, fetchItem);
 */
export async function mapAsync<T, U>(
  items: readonly T[],
  fn: (item: T, index: number) => Promise<U>,
  concurrency = Infinity,
): Promise<U[]> {
  if (concurrency === Infinity) {
    return Promise.all(items.map((item, i) => fn(item, i)));
  }

  const results: U[] = new Array(items.length);
  let index = 0;

  async function worker(): Promise<void> {
    while (index < items.length) {
      const i = index++;
      results[i] = await fn(items[i]!, i);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

// ================================================================
// エラーハンドリング
// ================================================================

export type SettledResult<T> =
  | { status: "fulfilled"; value: T }
  | { status: "rejected"; reason: unknown };

/**
 * Promise.allSettled の型付きラッパー。fulfilled/rejected を型で区別できる。
 *
 * @example
 * const results = await allWithErrors([fetch("/a"), fetch("/b")]);
 * const succeeded = results.filter(r => r.status === "fulfilled").map(r => r.value);
 * const failed    = results.filter(r => r.status === "rejected").map(r => r.reason);
 */
export async function allWithErrors<T>(
  promises: Promise<T>[],
): Promise<SettledResult<T>[]> {
  const settled = await Promise.allSettled(promises);
  return settled.map(r =>
    r.status === "fulfilled"
      ? { status: "fulfilled" as const, value: r.value }
      : { status: "rejected" as const, reason: r.reason },
  );
}

// ================================================================
// deferred（外部から制御できる Promise）
// ================================================================

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

/**
 * 外部から resolve/reject できる Promise（Deferred パターン）
 *
 * @example
 * const d = deferred<string>();
 * // ... 非同期処理の完了を待つ側
 * const result = await d.promise;
 * // ... 完了を通知する側
 * d.resolve("done");
 */
export function deferred<T>(): Deferred<T> {
  let resolve!: Deferred<T>["resolve"];
  let reject!: Deferred<T>["reject"];
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// ================================================================
// リトライ
// ================================================================

export interface RetryOptions {
  maxAttempts?: number;
  baseDelay?: number;
  maxDelay?: number;
  backoffFactor?: number;
  jitter?: boolean;
  onRetry?: (attempt: number, error: unknown) => void;
}

/**
 * 失敗した Promise を指数バックオフでリトライする
 *
 * @example
 * const data = await retry(() => fetch("/api/unstable").then(r => r.json()), {
 *   maxAttempts: 3,
 *   baseDelay: 500,
 * });
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelay = 500,
    maxDelay = 30_000,
    backoffFactor = 2,
    jitter = true,
    onRetry,
  } = options;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === maxAttempts) break;

      let delay = Math.min(baseDelay * Math.pow(backoffFactor, attempt - 1), maxDelay);
      if (jitter) delay = Math.random() * delay;

      onRetry?.(attempt, err);
      await sleep(delay);
    }
  }
  throw lastError;
}

// ================================================================
// メモ化
// ================================================================

/**
 * 非同期関数の結果をキャッシュする（TTL オプション付き）
 *
 * @example
 * const cachedFetch = memoizeAsync(
 *   (url: string) => fetch(url).then(r => r.json()),
 *   { ttl: 60_000 }, // 1分間キャッシュ
 * );
 * const data = await cachedFetch("/api/config"); // 2回目以降はキャッシュ
 */
export function memoizeAsync<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  options: { ttl?: number; keyFn?: (...args: A) => string } = {},
): (...args: A) => Promise<R> {
  const { ttl, keyFn = (...args) => JSON.stringify(args) } = options;
  const cache = new Map<string, { value: R; expiresAt?: number }>();

  return async (...args: A): Promise<R> => {
    const key = keyFn(...args);
    const cached = cache.get(key);
    if (cached) {
      if (!cached.expiresAt || Date.now() < cached.expiresAt) {
        return cached.value;
      }
      cache.delete(key);
    }

    const value = await fn(...args);
    cache.set(key, {
      value,
      expiresAt: ttl !== undefined ? Date.now() + ttl : undefined,
    });
    return value;
  };
}

// 使用例:
// await sleep(500);
// await withTimeout(slowOperation(), 3000);
// const results = await mapAsync(urls, fetchData, 5); // 最大5並列
// const data = await retry(() => fetchUnstable(), { maxAttempts: 3 });
